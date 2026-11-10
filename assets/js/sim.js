/* sim.js — 引导式可交互终端引擎（经典脚本：无模块、无网络请求、无第三方依赖）
 *
 * 练习内容只存在于 demo.html：<section class="exercise"> 的 data-* 属性
 * 加上 .sim-steps > .sim-step[data-cmd] > pre.sim-out。
 * 本引擎启动时遍历 DOM 构建状态并接线交互，文件内不含任何练习文案。
 * 练习按 DOM 顺序定位（window.SimDemo.getState(i) 的 i 是第几个 .exercise）。
 * 输入框键盘：Enter 提交；Tab 仅在能前缀补全时拦截；↑/↓ 翻阅本练习的提交历史。
 */
(function () {
  'use strict';

  function q(root, sel) { return root ? root.querySelector(sel) : null; }
  function qa(root, sel) { return Array.prototype.slice.call(root ? root.querySelectorAll(sel) : []); }

  /* 命令归一化：对读者输入与预期命令都跑。折空白、去掉末尾一个 /、去掉开头/空白后的 ./、
     安全引号互换。不做参数顺序、选项合并（-l -a ↔ -la）、~ ↔ 家目录、绝对/相对、大小写。
     strict=true 时跳过路径归一化（末尾 / 与 ./），用于斜杠会改变语义的步骤。 */
  function normalizeCmd(s, strict) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if (!strict) {
      if (s.length > 1 && s.charAt(s.length - 1) === '/') s = s.slice(0, -1); // 末尾一个 /
      s = s.replace(/(^|\s)\.\//g, '$1');                                       // 开头/空白后的 ./
    }
    s = s.replace(/'([^'$`\\]*)'/g, '"$1"');                                    // 安全引号互换（严格模式也保留）
    return s;
  }

  /* ---------------------------------------------------------------- *
   * 从一个 <section class="exercise"> 读出练习定义并装配交互
   * ---------------------------------------------------------------- */
  function buildExercise(section) {
    var mode = section.getAttribute('data-mode') || 'steps';
    var delay = parseInt(section.getAttribute('data-delay') || '0', 10) || 0;
    var basePrompt = section.getAttribute('data-prompt') || '$';

    /* 步骤定义：cmd / guide / note 取自可见元素；输出文本取 pre.sim-out（实体已被
       HTML 解析器还原）；data-prompt 表示「该步执行后生效的提示符」，后续步骤
       自动沿用，而该步自身的回显仍用之前的提示符（carry 即「之前的提示符」）。 */
    var carry = basePrompt;
    var steps = qa(section, '.sim-steps .sim-step').map(function (li) {
      var pre = q(li, 'pre.sim-out');
      var noteEl = q(li, '.sim-note');
      var guideEl = q(li, '.sim-guide');
      var step = {
        cmd: String(li.getAttribute('data-cmd') || '').replace(/\s+/g, ' ').trim(),
        /* data-ack：确认型步骤（终端里没有可敲的命令），值即确认按钮文字 */
        ack: String(li.getAttribute('data-ack') || '').trim(),
        /* 指导语只认可见的 .sim-guide 元素（无 JS 时也能读到），不读 data-* 属性 */
        guide: guideEl ? guideEl.textContent : '',
        /* 讲解句只认可见的 .sim-note 元素（无 JS 时也能读到），不再读 data-note */
        note: noteEl ? noteEl.textContent : '',
        prompt: carry,
        out: pre ? pre.textContent : ''
      };
      /* data-also：| 分隔的额外可接受写法；data-also-note：命中非规范写法时给读者的人话 */
      var alsoRaw = li.getAttribute('data-also') || '';
      step.also = alsoRaw.split('|').map(function (x) { return x.trim(); }).filter(Boolean);
      step.alsoNote = li.getAttribute('data-also-note') || '';
      /* data-strict：该步关闭路径归一化（末尾 / 与 ./），用于斜杠会改变语义的步 */
      step.strict = li.hasAttribute('data-strict');
      var override = li.getAttribute('data-prompt');
      if (override) carry = override;
      return step;
    });
    /* 构建完后预计算归一化结果：提交时直接比对，不再逐次解析 */
    steps.forEach(function (s) {
      s._norm = normalizeCmd(s.cmd, s.strict);
      /* 不做路径归一化的写法：strict 步据此识别「只差末尾斜杠」的输入 */
      s._normLoose = normalizeCmd(s.cmd, false);
      s._alsoNorms = s.also.map(function (x) { return normalizeCmd(x, s.strict); });
    });

    var st = { step: 0, tried: [], pending: 0, gen: 0, hist: [], histIdx: 0 };

    /* 进度小圆点按步数生成，作者不必在 HTML 里手数 li */
    var dotsEl = q(section, '.dots');
    if (dotsEl) {
      dotsEl.textContent = '';
      for (var di = 0; di < steps.length; di++) dotsEl.appendChild(document.createElement('li'));
    }

    function outputEl() { return q(section, '[data-role="output"]'); }
    function inputEl() { return q(section, '[data-role="input"]'); }
    function progressEl() { return q(section, '[data-role="progress"]'); }
    function promptEl() { return q(section, '[data-role="prompt"]'); }
    function doneEl() { return q(section, '[data-role="done"]'); }
    function inputLineEl() { return q(section, '.term-inputline'); }
    var cueEl = q(section, '[data-role="input-cue"]');

    /* 完成面板要能接管焦点：它只是展示容器，这里补一次 tabindex（不写进 HTML） */
    var doneNode = doneEl();
    if (doneNode && !doneNode.hasAttribute('tabindex')) doneNode.setAttribute('tabindex', '-1');

    /* 输入提示是界面层引导（不算终端内容）：首次聚焦或输入后消失，重置时恢复 */
    function hideCue() {
      if (cueEl) cueEl.hidden = true;
    }

    /* 下一个还要敲的步骤下标。steps 模式：step 是已展示完的步数、pending 是已接受
       还在延时里的步数，相加才是读者此刻该敲的那一步；set 模式不写这两个字段，
       取第一个还没试过的步骤（都试过就停在最后一个）。 */
    function nextIndex() {
      if (mode === 'set') {
        for (var i = 0; i < steps.length; i++) {
          if (st.tried.indexOf(steps[i].cmd) < 0) return i;
        }
        return steps.length - 1;
      }
      return Math.min(st.step + st.pending, steps.length - 1);
    }

    /* 与某一步匹配：归一化后的读者命令等于规范写法或任一 data-also 声明 */
    function matchesStep(step, raw) {
      var n = normalizeCmd(raw, step.strict);
      return n === step._norm || step._alsoNorms.indexOf(n) >= 0;
    }

    /* 每个输出行后补一个换行文本节点：DOM 文本里各行分隔开，屏幕渲染不受影响 */
    function appendLine(line) {
      var out = outputEl();
      out.appendChild(line);
      out.appendChild(document.createTextNode('\n'));
    }

    function printLine(text, cls) {
      if (!text) return;
      var line = document.createElement('div');
      line.className = 'oline' + (cls ? ' ' + cls : '');
      line.textContent = text;
      appendLine(line);
    }

    /* 回显「提示符 + 命令」，配色与教材终端块一致 */
    function echoCommand(promptText, cmd) {
      var line = document.createElement('div');
      line.className = 'oline echo';
      var p = document.createElement('span');
      p.className = 'prompt';
      p.textContent = promptText + ' ';
      var c = document.createElement('span');
      c.className = 'command';
      c.textContent = cmd;
      line.appendChild(p);
      line.appendChild(c);
      appendLine(line);
    }

    /* 「是否走完」的唯一判断口径：set 模式看已试过的条数，steps 模式看已到达的步数 */
    function finished() {
      return mode === 'set'
        ? st.tried.length >= steps.length
        : st.step + st.pending >= steps.length;
    }

    function progressText() {
      if (finished() && steps.length) return '已完成 · 共 ' + steps.length + ' 步';
      if (mode === 'set') return '已尝试 ' + st.tried.length + ' / ' + steps.length;
      return '第 ' + (nextIndex() + 1) + ' 步 / 共 ' + steps.length + ' 步';
    }

    /* 常显「本步指导」：当前步的指导语与命令实时渲染到卡片顶部，走完后收尾 */
    function renderGuide() {
      var textEl = q(section, '[data-role="guide-text"]');
      var cmdEl = q(section, '[data-role="guide-cmd"]');
      var cmdLine = q(section, '[data-role="guide-cmd-line"]');
      var firstEl = q(section, '[data-role="guide-first"]');
      if (finished()) {
        if (textEl) textEl.textContent = '这一组走完了。想再走一遍，就点下面的「重来一次」。';
        if (cmdEl) cmdEl.textContent = '';
        if (cmdLine) cmdLine.hidden = true;
        if (firstEl) firstEl.hidden = true;
        return;
      }
      var idx = nextIndex();
      var item = steps[idx];
      if (textEl) textEl.textContent = item ? item.guide : '';
      /* 确认型步骤没有命令：不给「本步要敲」留空的或假的命令 */
      if (item && item.ack) {
        if (cmdEl) cmdEl.textContent = '';
        if (cmdLine) cmdLine.hidden = true;
      } else {
        if (cmdEl) cmdEl.textContent = item ? item.cmd : '';
        if (cmdLine) cmdLine.hidden = !item;
      }
      if (firstEl) firstEl.hidden = idx !== 0;
    }

    function syncProgress() {
      var progress = progressEl();
      if (progress) progress.textContent = progressText();
      var doneCount = mode === 'set' ? st.tried.length : st.step + st.pending;
      var dots = qa(section, '.dots li');
      for (var i = 0; i < dots.length; i++) dots[i].className = i < doneCount ? 'on' : '';
      var item = steps[nextIndex()];
      var prompt = promptEl();
      if (prompt) prompt.textContent = item ? item.prompt : basePrompt;
      /* 确认型步骤：收起输入行、「照着敲」和符号行，工具条里露出确认按钮 */
      var ack = mode !== 'set' && !finished() && !!(item && item.ack);
      var line = inputLineEl();
      if (line) line.hidden = ack;
      if (fillBtn) fillBtn.hidden = ack;
      var symbols = q(section, '.symbols-row');
      if (symbols) symbols.hidden = ack;
      /* 收起确认按钮会把焦点丢回 body：先记下它是否正握着焦点，收走后交回输入框 */
      var focusOnAck = !!ackBtn && document.activeElement === ackBtn;
      if (ackBtn) {
        ackBtn.hidden = !ack;
        if (ack) ackBtn.textContent = item.ack;
      }
      if (ack) {
        /* 输入行已收起：清掉残留值，别让读者把命令塞进看不见的框里；
           焦点如果还在这个已隐藏的输入框里，就交给确认按钮（口径同 finish），
           否则它落在不可渲染元素上，:focus-within 高亮和 Tab 起点都不对 */
        var inp = inputEl();
        if (inp) {
          inp.value = '';
          if (ackBtn && document.activeElement === inp) {
            try {
              ackBtn.focus({ preventScroll: true });
            } catch (err) {
              ackBtn.focus();
            }
          }
        }
      } else if (focusOnAck) {
        /* 离开 ack 态：确认按钮已收起，焦点交回本练习输入框（口径同 finish） */
        var back = inputEl();
        if (back) {
          try {
            back.focus({ preventScroll: true });
          } catch (err) {
            back.focus();
          }
        }
      }
      renderGuide();
    }

    function finish() {
      var done = doneEl();
      if (done) done.hidden = false;
      /* 走完后收起输入行：完成面板已给出下一步动作，留着输入框只会误导入 */
      var line = inputLineEl();
      if (line) line.hidden = true;
      /* 「照着敲」「重置」和符号行一起收起：输入框都藏了，留着它们只会误导入
         （点「照着敲」会把命令写进看不见的输入框） */
      var tools = q(section, '.term-tools');
      if (tools) tools.hidden = true;
      var symbols = q(section, '.symbols-row');
      if (symbols) symbols.hidden = true;
      /* 输入行收走后焦点无处可留（浏览器会把它丢回 body，Tab 得从文档开头重走），
         交给完成面板：它是此刻唯一有意义的落点 */
      if (done) {
        try {
          done.focus({ preventScroll: true });
        } catch (err) {
          done.focus();
        }
      }
      /* data-prompt 语义：该步执行后生效、供后续步沿用。最后一步没有后续步，
         完成时显式应用它的 post-prompt，避免输入行停留在上一步的目录。 */
      var lis = qa(section, '.sim-steps .sim-step');
      var lastLi = lis[lis.length - 1];
      var postPrompt = lastLi ? lastLi.getAttribute('data-prompt') : null;
      var prompt = promptEl();
      if (prompt) prompt.textContent = postPrompt
        || (steps.length ? steps[steps.length - 1].prompt : basePrompt);
    }

    function reset() {
      st.gen += 1;              /* 作废还在等展示延时的定时器 */
      st.step = 0;
      st.pending = 0;
      st.tried.length = 0;
      st.hist.length = 0;       /* 历史属于本练习实例，重置即清空并复位游标 */
      st.histIdx = 0;
      if (outputEl()) outputEl().textContent = '';
      if (inputEl()) inputEl().value = '';
      if (doneEl()) doneEl().hidden = true;
      if (inputLineEl()) inputLineEl().hidden = false;
      var tools = q(section, '.term-tools');
      if (tools) tools.hidden = false;
      var symbols = q(section, '.symbols-row');
      if (symbols) symbols.hidden = false;
      if (inputEl()) inputEl().blur();
      if (cueEl) cueEl.hidden = false;
      syncProgress();
    }

    function schedule(fn) {
      if (!delay) { fn(); return; }
      var gen = st.gen;
      window.setTimeout(function () { if (st.gen === gen) fn(); }, delay);
    }

    /* 敲错：温和引导，只说这一步该敲什么，不学真实 shell 报错 */
    function guide(raw) {
      var item = steps[nextIndex()];
      var msg = '别急，这一步要敲的是 ' + item.cmd + '。' + item.guide;
      if (item.strict && normalizeCmd(raw, false) === item._normLoose) {
        /* 严格步的规范写法自己带不带尾斜杠，决定该给哪个方向的提示 */
        if (item.cmd.charAt(item.cmd.length - 1) === '/') {
          msg = '这一步的末尾斜杠不能省：带斜杠表示目标是目录，去掉斜杠它会被当成文件名，结果是另一回事。这一步要观察的正是带斜杠时的结果。';
        } else {
          msg = '这一步的目标末尾不要加斜杠：加上斜杠它会被当成目录，结果就不是这一步要看的了。这一步要观察的正是没有斜杠时的结果。';
        }
      } else if (mode === 'set') {
        var left = steps.filter(function (s) { return st.tried.indexOf(s.cmd) < 0; });
        if (left.length && !left.some(function (s) { return matchesStep(s, raw); })) {
          msg = '这一步可以敲 ' + left.map(function (s) { return s.cmd; }).join('、') + ' 里任意一条，' + msg;
        }
      } else if (raw) {
        var known = steps.some(function (s) { return matchesStep(s, raw); });
        if (known) {
          var done = steps.some(function (s) {
            return matchesStep(s, raw) && st.tried.indexOf(s.cmd) >= 0;
          });
          msg = (done ? '这条刚才已经敲过了。' : '命令本身没错，只是顺序不一样。') + msg;
        }
      }
      printLine(msg + '照着提示再试一次就好，敲错了不算数。这个练习里的终端只认这一步写好的写法，以及它标注的等价写法；如果你觉得自己敲的跟预期是一回事，点「照着敲」对照一下。', 'guide');
    }

    /* 确认型步骤的点击：与普通步一样推进进度，但不回显命令、不加「（讲解：…）」
       前缀——这一行就是 .sim-note 原文 */
    function acknowledge() {
      if (mode === 'set') return;
      var idx = st.step + st.pending;
      if (idx >= steps.length) return;
      var item = steps[idx];
      if (!item || !item.ack) return;
      printLine(item.out, 'out');
      printLine(item.note, 'note');
      st.pending += 1;
      schedule(function () {
        st.pending -= 1;
        st.step += 1;
        syncProgress();
        if (st.step >= steps.length) finish();
      });
    }

    function submitSteps(raw, typed) {
      var idx = st.step + st.pending;
      if (idx >= steps.length) {
        printLine('这几步都敲完了，点「重来一次」可以再走一遍。', 'guide');
        if (inputEl()) inputEl().value = '';
        return;
      }
      var item = steps[idx];
      if (!matchesStep(item, raw)) { guide(raw); return; }
      /* 回显用步骤定义里的提示符（item.prompt）：延时窗口里连敲时，DOM 里的
         提示符节点可能已经走到下一步了，照读会写出过期提示符 */
      echoCommand(item.prompt, typed);
      printLine(item.out, 'out');
      if (item.note) printLine('（讲解：' + item.note + '）', 'note');
      if (item.alsoNote && raw !== item.cmd) printLine(item.alsoNote, 'note');
      if (inputEl()) inputEl().value = '';
      st.tried.push(item.cmd);
      /* 先登记 pending 再排定时器：窗口里的下一次回车会拿到正确的下一步；
         定时器按先进先出各把 step 推进一格，重复回车不会再排一个定时器 */
      st.pending += 1;
      /* 此处不刷新进度：data-delay 的语义是「停顿后再进入下一步」，进度、圆点、
         提示符、本步指导统一等定时器回调里推进（回显提示符已由
         echoCommand(item.prompt, raw) 独立保证，不依赖这次同步） */
      schedule(function () {
        st.pending -= 1;
        st.step += 1;
        syncProgress();
        if (st.step >= steps.length) finish();
      });
    }

    function submitSet(raw, typed) {
      var item = null;
      for (var i = 0; i < steps.length; i++) if (matchesStep(steps[i], raw)) item = steps[i];
      if (!item) { guide(raw); return; }
      if (st.tried.indexOf(item.cmd) >= 0) {
        var left = steps.length - st.tried.length;
        echoCommand(item.prompt, typed);
        printLine(left > 0
          ? '这条已经试过了，换一条试试 —— 还有 ' + left + ' 条没敲过。'
          : '这 ' + steps.length + ' 条都试过了，想再看一遍就点「重来一次」。', 'guide');
        if (inputEl()) inputEl().value = '';
        return;
      }
      echoCommand(item.prompt, typed);
      printLine(item.out, 'out');
      if (item.note) printLine('（讲解：' + item.note + '）', 'note');
      if (item.alsoNote && raw !== item.cmd) printLine(item.alsoNote, 'note');
      if (inputEl()) inputEl().value = '';
      st.tried.push(item.cmd);
      syncProgress();
      if (st.tried.length >= steps.length) finish();
    }

    function submit(value) {
      /* typed 保留读者原文（仅去首尾空白）；raw 再折叠内部空白，用于匹配 */
      var typed = String(value === null || value === undefined ? '' : value).trim();
      if (!steps.length) return;
      /* 确认型步骤没有可敲的命令：回车不走输入提交路径，只把读者指向确认按钮 */
      if (mode !== 'set' && !finished() && st.pending === 0) {
        var cur = steps[nextIndex()];
        if (cur && cur.ack) {
          printLine('这一步在终端里没有要敲的命令，点「' + cur.ack + '」继续。', 'guide');
          return;
        }
      }
      if (!typed) return;
      /* 所有非空提交都入栈（含敲错原文、被 guide() 拒绝的原文），按提交顺序 */
      st.hist.push(typed);
      st.histIdx = st.hist.length;
      var raw = typed.replace(/\s+/g, ' ');
      if (mode === 'set') submitSet(raw, typed);
      else submitSteps(raw, typed);
    }

    /* 手机符号条：插入到光标处（光标不可用时退化为末尾），不自动提交 */
    function insertAtCursor(text) {
      var el = inputEl();
      if (!el) return;
      /* 输入行已收起（ack 步 / 完成态）：别再往看不见的框里灌字，也别抢焦点 */
      var line = inputLineEl();
      if (line && line.hidden) return;
      var value = el.value;
      var start = typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
      var end = typeof el.selectionEnd === 'number' ? el.selectionEnd : value.length;
      el.value = value.slice(0, start) + text + value.slice(end);
      el.focus();
      try { el.setSelectionRange(start + text.length, start + text.length); } catch (e) { /* 忽略 */ }
    }

    /* Tab 前缀补全的候选集：steps 模式只看当前该敲的那一步；set 模式看所有还没试过的步骤 */
    function tabCandidates() {
      var list = [];
      if (mode === 'set') {
        steps.forEach(function (s) {
          if (st.tried.indexOf(s.cmd) >= 0) return;
          list.push(s.cmd);
          list = list.concat(s.also);
        });
      } else {
        var item = steps[nextIndex()];
        if (item) { list.push(item.cmd); list = list.concat(item.also); }
      }
      return list;
    }

    /* 只做前缀补全：候选须以输入值为非空前缀且补全后与现值不同；多候选取归一化后
       最短的一条（并列取先出现的那条），不弹列表。无匹配返回 null（不拦截）。 */
    function complete(raw) {
      if (!raw) return null;
      /* 全部步骤走完后不再补全：此时没有「下一步」可提示，Tab 回归浏览器默认行为 */
      if (finished()) return null;
      var best = null;
      var bestNorm = '';
      tabCandidates().forEach(function (c) {
        if (!c || c === raw || c.indexOf(raw) !== 0) return;
        var n = normalizeCmd(c);
        if (best === null || n.length < bestNorm.length) { best = c; bestNorm = n; }
      });
      return best;
    }

    function setInputValue(v) {
      var el = inputEl();
      if (!el) return;
      el.value = v;
      try { el.setSelectionRange(v.length, v.length); } catch (e) { /* 忽略 */ }
    }

    /* ---- 控件接线 ---- */
    var input = inputEl();
    if (input) {
      input.addEventListener('keydown', function (ev) {
        /* 输入法候选框里的回车（isComposing / keyCode 229）不提交，也不拦默认行为 */
        if (ev.isComposing || ev.keyCode === 229) return;
        var isTab = ev.key === 'Tab' || ev.keyCode === 9;
        var isUp = ev.key === 'ArrowUp' || ev.keyCode === 38;
        var isDown = ev.key === 'ArrowDown' || ev.keyCode === 40;
        /* 只有我们要接管的键(Tab/↑/↓)才因 Ctrl/Alt/Meta 组合而让路；Enter 带修饰键照常提交 */
        if ((isTab || isUp || isDown) && (ev.ctrlKey || ev.altKey || ev.metaKey)) return;
        /* Tab 只在真能补全时拦截：它是键盘用户离开输入框的唯一通道，无条件拦就是键盘陷阱 */
        if (isTab && !ev.shiftKey) {
          var done = complete(input.value);
          if (done) {
            ev.preventDefault();
            setInputValue(done);
          }
          return;
        }
        /* ↑ 往回翻历史，到最早一条停住；↓ 往回翻，翻过最新一条则清空。没历史就不拦截 */
        if (isUp && !ev.shiftKey) {
          if (!st.hist.length) return;
          ev.preventDefault();
          if (st.histIdx > 0) st.histIdx -= 1;
          setInputValue(st.hist[st.histIdx]);
          return;
        }
        if (isDown && !ev.shiftKey) {
          if (!st.hist.length) return;
          /* 游标已在「最新之后」：↓ 无历史可翻，放行且不动读者手敲的草稿 */
          if (st.histIdx >= st.hist.length) return;
          ev.preventDefault();
          if (st.histIdx < st.hist.length) st.histIdx += 1;
          setInputValue(st.histIdx < st.hist.length ? st.hist[st.histIdx] : '');
          return;
        }
        if (ev.key === 'Enter' || ev.keyCode === 13) {
          ev.preventDefault();
          submit(input.value);
        }
      });
      input.addEventListener('focus', hideCue);
      input.addEventListener('input', hideCue);
    }

    /* 确认型步骤的按钮由引擎生成（练习文案只在 data-ack 里）：只在确实有
       确认型步骤的练习里创建，普通练习不该多出一个确认按钮 */
    var ackBtn = null;
    if (mode !== 'set' && steps.some(function (s) { return s.ack; })) {
      var toolsBox = q(section, '.term-tools');
      if (toolsBox) {
        ackBtn = document.createElement('button');
        ackBtn.type = 'button';
        ackBtn.className = 'btn';
        ackBtn.setAttribute('data-action', 'ack');
        ackBtn.hidden = true;
        toolsBox.appendChild(ackBtn);
        ackBtn.addEventListener('click', acknowledge);
      }
    }

    var fillBtn = q(section, '[data-action="fill"]');
    if (fillBtn) fillBtn.addEventListener('click', function () {
      var item = steps[nextIndex()];
      if (item && inputEl()) {
        inputEl().value = item.cmd;
        inputEl().focus();
      }
    });

    var resetBtn = q(section, '[data-action="reset"]');
    if (resetBtn) resetBtn.addEventListener('click', reset);
    var restartBtn = q(section, '[data-role="done"] [data-action="restart"]');
    if (restartBtn) restartBtn.addEventListener('click', reset);

    qa(section, '[data-role="symbols"] [data-insert]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        insertAtCursor(btn.getAttribute('data-insert'));
      });
    });

    var term = q(section, '.term');
    if (term) term.addEventListener('click', function (ev) {
      if (ev.target && ev.target.tagName === 'BUTTON') return;
      /* 拖选输出区文字后松手也会触发 click；已有选区时不抢焦点，免得选区被清掉 */
      var sel = window.getSelection && window.getSelection();
      if (sel && String(sel).length) return;
      /* 完成态输入行已收起，不强行聚焦一个隐藏的输入框 */
      var line = inputLineEl();
      if (line && line.hidden) return;
      if (inputEl()) inputEl().focus();
    });

    reset();

    return {
      getState: function () {
        /* step 保持契约里的「已完成（已展示完）步数」；窗口内被接受但还没展示完的
           步数单列在 pending 里，读者此刻该敲的是 step + pending。 */
        var step = mode === 'set' ? st.tried.length : st.step;
        return {
          step: step,
          pending: mode === 'set' ? 0 : st.pending,
          total: steps.length,
          done: step >= steps.length,
          tried: st.tried.slice()
        };
      }
    };
  }

  /* ---- 启动：按 DOM 顺序装配全部练习 ---- */
  try {
    var engines = qa(document, '.exercise').map(buildExercise);

    window.SimDemo = {
      getState: function (i) {
        var e = engines[i - 1];
        return e ? e.getState() : null;
      }
    };
  } catch (err) {
    /* 装配中途抛错：摘掉 js 类退回无 JS 形态，别停在半初始化的假终端上。 */
    document.documentElement.classList.remove('js');
    if (window.console && console.warn) console.warn('[sim] 引擎启动失败，已退回无 JS 形态', err);
  }
})();
