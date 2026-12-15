/* Linux 实验沙箱：页面逻辑。默认终端层是 @wterm/dom（?term=xterm 回退 xterm.js），
   依赖 addon-fit.js（仅 xterm 回退路径）与 cases.js。 */
(function () {
"use strict";

const STATUS = document.getElementById("sandbox-status");
const MAIN = document.getElementById("sandbox-main");
const CARD = document.getElementById("sandbox-card");
const CARD_TITLE = document.getElementById("sandbox-card-title");
const CARD_BODY = document.getElementById("sandbox-card-body");
const CARD_ACTIONS = document.getElementById("sandbox-card-actions");
const TERMINAL_EL = document.getElementById("terminal");
const TITLE_EL = document.getElementById("sandbox-title");
const RUNTIME_HINT = document.getElementById("sandbox-runtime-hint");
const TOOLS_HINT = document.getElementById("sandbox-tools-hint");
const LICENSE_DISTRO = document.getElementById("sandbox-license-distro");
const RESTART_BTN = document.getElementById("sandbox-restart");
const NOTICE = document.getElementById("sandbox-notice");
const SHELL = document.getElementById("sandbox-shell");
const COLLAPSE_BTN = document.getElementById("sandbox-collapse");
const META_EL = document.getElementById("sandbox-meta");
const BOOTLOG_EL = document.getElementById("sandbox-bootlog");
const BOOTLOG_EXPAND = document.getElementById("sandbox-bootlog-expand");
const BOOTLOG_OVERLAY = document.getElementById("sandbox-bootlog-overlay");
const BOOTLOG_OVERLAY_BODY = document.getElementById("sandbox-bootlog-overlay-body");
const BOOTLOG_OVERLAY_CLOSE = document.getElementById("sandbox-bootlog-overlay-close");
const CHROME_EL = document.querySelector(".sandbox-chrome");

const state = {
  stage: "boot",
  reason: null,
  coi: window.crossOriginIsolated === true,
  transport: null,
  bootMs: null,
  error: null
};

// 终端层选择：默认 wterm；?term=xterm 回退到现有 xterm 实现（两套互斥，只初始化其中一个）。
const TERM_KIND = new URLSearchParams(location.search).get("term") === "xterm" ? "xterm" : "wterm";

let term = null;
// 仅 xterm 模式：FitAddon 实例。
let fit = null;
// 仅 wterm 模式：WTerm 实例与 init 完成标志。
let wterm = null;
let wtermReady = false;
// init() 之前 write() 会丢数据：先按序缓存，init 后 flush。
let wtermEarly = [];
let wtermPendingOnData = null;
// shell 最近一次获知的 cols/rows，只在变化时调 shell.resize。
let shellCols = 0;
let shellRows = 0;
let shell = null;
let kernel = null;
let shellAlive = false;
let shellExitShown = false;
let setupRun = null;
let commandWait = null;
let echoFilter = null;
let outputMode = "live";
let outputBuffer = "";
// setup 收尾清屏后，最后一步 marker 的换行可能与 shell 提示符分块到达：
// 在首个非换行字符前剥掉前导 \r/\n，状态位跨 chunk 保持，不依赖定时器。
let stripSetupLeadingEol = false;
// 写入串行化：同一 tick 的 onData 合并成一次 shell.write，按 FIFO 顺序 await。
let shellQueue = null;
let shellWriting = false;
let imeHintShown = false;
// IME 组合态补偿：本次组合内已按 keydown 补发的按键数（去重依据），
// 以及提交后需要吞掉的重复 input（xterm 的提交路径）。
// imeComposing 标记组合是否仍在进行；imePendingKey 只记录「组合开始前那一次可打印
// 229 keydown」已发出的字符（单一 pending），任何新的 keydown 都替换/清空它，
// compositionend 后清空，不依赖任何墙钟时间窗。
let imeForwarded = 0;
let imeComposing = false;
let imePendingKey = null;
// 浏览器报告的本次组合当前文本（compositionupdate），用于结构性核对提交文本。
let imeComposingText = "";
// 组合内发生过 Ctrl/Meta/Alt 接管（一次性）：compositionend 的 event.data 为空
// （Safari 空提交形态）时不再做三源回退，直接丢弃并复位。
let imeTakenOver = false;
// 组合被 Escape 或 window.blur 打断过（一次性）：下一次 compositionstart 属于旧组合，
// 必须清零已转发计数与 pending；否则视为同一组合重启，保留去重依据。
let imeCancelled = false;
// 不可读的 229 keydown 等待浏览器默认文本插入的 input 事件（自己写一次，防双发）。
let imePendingTextInput = false;
// compositionend 之后，下一条匹配的 insertCompositionText / isComposing input 属于
// 同一次提交的重复写入，吞掉一次；由下一条 keydown 复位（结构性一次性标记，无定时器）。
let imeSwallowInput = false;
// 仅 wterm 模式的 Safari 空 compositionend 补偿：wterm 只认 e.data，Safari 某些路径给空串，
// 候选文本会整体丢失。wtermCompositionText 记录本轮最后一次 compositionupdate 的 data；
// wtermCommitHandled 是「本轮已提交/已转发」状态位（compositionstart 清零、提交后置位），
// 不使用墙钟时间窗：同一轮组合绝不双发；data 非空时完全交给 wterm 自己处理。
let wtermCompositionText = "";
let wtermCommitHandled = false;
// 本轮组合是否进行中、是否已被 Escape 取消（均为结构性一次性状态，compositionstart 清零）。
// 被取消（或已失焦）的组合不得把 preedit 当成提交写进 shell。
let wtermComposing = false;
let wtermCompositionCancelled = false;
let echoUnknownNoticeShown = false;
let diag = null;

// 启动清单：每行一条真实阶段，ms 一律是 performance.now() 差值（不写死）。
const bootLog = [];
// 状态栏信息行四项：transport / cpus / 内存 MiB / 镜像文件名。
const metaInfo = {
  transport: "unknown",
  cpus: null,
  memoryMiB: null,
  image: null
};

const sandbox = {
  termKind: TERM_KIND,
  stage: state.stage,
  reason: state.reason,
  coi: state.coi,
  transport: null,
  bootMs: null,
  error: null,
  bootLog,
  config: null,
  run(cmd) {
    if (!shell || !shellAlive) {
      return Promise.reject(new Error("终端还没有就绪"));
    }
    const text = String(cmd).replace(/\r?\n$/, "");
    return writeShell(text + "\n");
  },
  // 同步返回终端可见文本：xterm 用内部行 DOM，wterm 优先用行网格（避免混入
  // textarea 与 .term-announcements），取不到再退整个 #terminal。
  screenText() {
    if (TERM_KIND === "xterm") {
      const rows = TERMINAL_EL.querySelector(".xterm-rows");
      if (rows) return rows.innerText || "";
    }
    const grid = TERMINAL_EL.querySelector(".term-grid");
    if (grid) return grid.innerText || "";
    return TERMINAL_EL.innerText || "";
  }
};
window.__sandbox = sandbox;

function mergeChapterCases() {
  const chapterNames = [
    "SANDBOX_CASES_CH02",
    "SANDBOX_CASES_CH03",
    "SANDBOX_CASES_CH04",
    "SANDBOX_CASES_CH05",
    "SANDBOX_CASES_CH06",
    "SANDBOX_CASES_CH07",
    "SANDBOX_CASES_CH08",
    "SANDBOX_CASES_CH09",
    "SANDBOX_CASES_CH10",
    "SANDBOX_CASES_CH11"
  ];
  const merged = [];
  for (const name of chapterNames) {
    const list = window[name];
    if (Array.isArray(list)) merged.push(...list);
  }
  const map = Object.create(null);
  for (const item of merged) {
    if (item && item.id) map[item.id] = item;
  }
  window.SANDBOX_CASES = merged;
  window.SANDBOX_CASE_MAP = map;
}

mergeChapterCases();

function syncState() {
  sandbox.stage = state.stage;
  sandbox.reason = state.reason;
  sandbox.coi = state.coi;
  sandbox.transport = state.transport;
  sandbox.bootMs = state.bootMs;
  sandbox.error = state.error;
}

/** 状态栏信息行：文本与 data-* 同步刷新（transport 要等内核启动后才有值）。 */
function renderMeta() {
  if (!META_EL) return;
  const transport = metaInfo.transport || "unknown";
  const cpus = Number.isInteger(metaInfo.cpus) ? String(metaInfo.cpus) : "";
  const memory = Number.isInteger(metaInfo.memoryMiB) ? String(metaInfo.memoryMiB) : "";
  const image = metaInfo.image || "";
  // 四个属性每次都完整覆写（未知时为空串），不留下静态初值或其他路径的旧值。
  META_EL.dataset.transport = transport;
  META_EL.dataset.cpus = cpus;
  META_EL.dataset.memoryMib = memory;
  META_EL.dataset.image = image;
  META_EL.textContent = [
    transport,
    (cpus || "?") + " cpus",
    (memory || "?") + " MiB",
    image || "未知镜像"
  ].join(" · ");
}

/** 记录一个启动阶段：先算真实耗时，再补一行清单并同步 window.__sandbox.bootLog。
 * status: "ok"（默认）/ "warn" / "fail"；失败行用同宽（标记内 6 字符）的不同标记。
 */
function bootPhaseMark(status) {
  return status === "fail" ? "[ FAIL ]" : status === "warn" ? "[ WARN ]" : "[  OK  ]";
}

function recordBootPhase(label, startedAt, status) {
  const ms = Math.max(0, Math.round(performance.now() - startedAt));
  const phaseStatus = status === "fail" || status === "warn" ? status : "ok";
  const mark = bootPhaseMark(phaseStatus);
  bootLog.push({ label, ms, status: phaseStatus });
  if (BOOTLOG_EL) {
    const line = document.createElement("div");
    line.className = "sandbox-bootlog-line";
    line.dataset.ms = String(ms);
    line.dataset.status = phaseStatus;
    line.textContent = mark + " " + label + " (" + ms + " ms)";
    BOOTLOG_EL.appendChild(line);
    // 清单只有 3 行高（窄屏更明显）：始终滚到最新阶段，否则会标 WARN/FAIL 的
    // 「网络/内核/shell/回显」等后段阶段全被藏在滚动区外。
    BOOTLOG_EL.scrollTop = BOOTLOG_EL.scrollHeight;
  }
  // boot 期间浮层可能已经打开：增量追加新阶段（不重建 DOM，焦点不丢），
  // 保证行数始终等于 bootLog.length。
  if (isBootLogOverlayOpen()) appendBootLogOverlayLine(bootLog[bootLog.length - 1]);
  return ms;
}

/** 浮层是否可见（hidden 之外还要按计算样式判断，避免 hidden 被 CSS 覆盖时误判）。 */
function isBootLogOverlayOpen() {
  return !!BOOTLOG_OVERLAY && !BOOTLOG_OVERLAY.hidden;
}

/** 把焦点交给终端，但浮层可见时跳过：模态浮层期间焦点必须留在浮层内，
 * 否则用户以为在浮层里敲键，字节却进了 shell。 */
function focusTerminal() {
  if (!term || isBootLogOverlayOpen()) return;
  term.focus();
}

/** 追加一行浮层清单：顺序、data-ms、状态标记都与启动清单一致。 */
function appendBootLogOverlayLine(entry) {
  if (!BOOTLOG_OVERLAY_BODY) return;
  const line = document.createElement("div");
  line.className = "sandbox-bootlog-overlay-line";
  line.dataset.ms = String(entry.ms);
  line.dataset.status = entry.status || "ok";
  line.textContent = bootPhaseMark(entry.status) + " " + entry.label + " (" + entry.ms + " ms)";
  BOOTLOG_OVERLAY_BODY.appendChild(line);
}

/** 按当前 bootLog 重建浮层内容（仅打开时用；打开后的增长走增量 append）。 */
function renderBootLogOverlay() {
  if (!BOOTLOG_OVERLAY_BODY) return;
  BOOTLOG_OVERLAY_BODY.textContent = "";
  for (const entry of bootLog) appendBootLogOverlayLine(entry);
}

function openBootLogOverlay() {
  if (!BOOTLOG_OVERLAY) return;
  // 打开时按当前 bootLog 渲染，静态时刻行数即等于 bootLog.length。
  renderBootLogOverlay();
  BOOTLOG_OVERLAY.hidden = false;
  if (BOOTLOG_EXPAND) BOOTLOG_EXPAND.setAttribute("aria-expanded", "true");
  // 模态浮层：焦点进入浮层（关闭按钮），Esc/回车都作用在浮层上。
  if (BOOTLOG_OVERLAY_CLOSE) BOOTLOG_OVERLAY_CLOSE.focus();
}

/** 关闭浮层。toTerminal=true 时把焦点还给终端（鼠标/背景/Esc 关闭：用户下一步就是敲命令）；
 * toTerminal=false 时留给「查看全部」按钮（键盘 Tab → 回车关闭：保持 Tab 导航连续）。
 */
function closeBootLogOverlay(toTerminal) {
  if (!BOOTLOG_OVERLAY) return;
  BOOTLOG_OVERLAY.hidden = true;
  if (BOOTLOG_EXPAND) BOOTLOG_EXPAND.setAttribute("aria-expanded", "false");
  if (toTerminal) focusTerminal();
  else if (BOOTLOG_EXPAND) BOOTLOG_EXPAND.focus();
}

if (BOOTLOG_EXPAND && BOOTLOG_OVERLAY) {
  // 关闭按钮的 click 由键盘 Enter/Space 合成时 detail === 0；真实指针点击 detail >= 1。
  // 用它区分「键盘导航到关闭按钮」与「鼠标点关闭」，以决定关闭后焦点去向。
  BOOTLOG_EXPAND.addEventListener("click", (event) => {
    if (BOOTLOG_OVERLAY.hidden) openBootLogOverlay();
    else closeBootLogOverlay(event.detail !== 0);
  });
  if (BOOTLOG_OVERLAY_CLOSE) {
    BOOTLOG_OVERLAY_CLOSE.addEventListener("click", (event) => {
      closeBootLogOverlay(event.detail !== 0);
    });
  }
  // Esc 只在浮层可见时用于关闭浮层：capture 阶段拦下，连 xterm/wterm 的 textarea
  // keydown 都不让它到达，保证不会同时把 \x1b 送进 shell；浮层关闭时 Esc 原样进终端。
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !isBootLogOverlayOpen()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeBootLogOverlay(true);
  }, true);
  // 点浮层背景关闭：只认背景本身（点面板不关），关闭后焦点回终端。
  BOOTLOG_OVERLAY.addEventListener("click", (event) => {
    if (event.target === BOOTLOG_OVERLAY) closeBootLogOverlay(true);
  });
}

/** 终端与启动清单只在真正拿到内核配置后显示；内核未启动的路径保持隐藏。 */
function setRuntimeInfoVisible(visible) {
  if (META_EL) META_EL.hidden = !visible;
  if (BOOTLOG_EL) BOOTLOG_EL.hidden = !visible;
  // 清单不存在时「查看全部」没有意义：与清单同步显隐。
  if (BOOTLOG_EXPAND) BOOTLOG_EXPAND.hidden = !visible;
  syncChromeHeight();
}

/** 把 chrome 的实际高度写给 .sandbox-card 定位用，卡片不压住状态行/启动清单。 */
function syncChromeHeight() {
  if (!MAIN || !CHROME_EL) return;
  MAIN.style.setProperty("--sandbox-chrome-h", CHROME_EL.getBoundingClientRect().height + "px");
}

if (CHROME_EL && typeof ResizeObserver === "function") {
  new ResizeObserver(syncChromeHeight).observe(CHROME_EL);
}

function setStage(stage, label) {
  state.stage = stage;
  STATUS.dataset.stage = stage;
  STATUS.textContent = label;
  syncState();
}

function showNotice(text, kind) {
  if (!NOTICE) return;
  NOTICE.textContent = String(text) + "（点此关闭）";
  NOTICE.dataset.kind = kind || "info";
  NOTICE.hidden = false;
}

function hideNotice() {
  if (!NOTICE) return;
  NOTICE.hidden = true;
  NOTICE.textContent = "";
}

if (NOTICE) {
  // 提示条不在输入流里，但点击会抢走 xterm 的焦点；关闭后要把焦点还回去。
  NOTICE.addEventListener("mousedown", (event) => event.preventDefault());
  NOTICE.addEventListener("click", () => {
    hideNotice();
    focusTerminal();
  });
}

/** xterm 路径：容器尺寸变化后 fit，再把新网格同步给 shell（同一尺寸不重复调）。 */
function xtermFitAndResize() {
  if (!term || !fit) return;
  try {
    fit.fit();
  } catch (err) {
    /* 布局尚未完成时忽略 */
  }
  applyShellResize(term.cols, term.rows);
}

// 折叠/展开、提示条出现等造成容器尺寸变化后统一重算：两套终端各走自己的 fit。
function refitTerminal() {
  if (fit) xtermFitAndResize();
  if (wterm) {
    try {
      wterm.fit();
    } catch (err) {
      /* 布局尚未完成时忽略 */
    }
  }
}

if (COLLAPSE_BTN && SHELL) {
  COLLAPSE_BTN.addEventListener("click", () => {
    const collapsed = SHELL.getAttribute("data-collapsed") === "1";
    if (collapsed) {
      SHELL.removeAttribute("data-collapsed");
      COLLAPSE_BTN.setAttribute("aria-expanded", "true");
    } else {
      SHELL.setAttribute("data-collapsed", "1");
      COLLAPSE_BTN.setAttribute("aria-expanded", "false");
    }
    // 展开后容器尺寸变了：等下一帧再 fit，避免终端按 0 高度计算。
    if (collapsed && (fit || wterm)) {
      requestAnimationFrame(() => {
        refitTerminal();
        // 展开后容器重新出现，焦点还给终端，直接敲键就能输入。
        focusTerminal();
      });
    }
  });
}

function addParagraph(text, className) {
  const p = document.createElement("p");
  p.textContent = text;
  if (className) p.className = className;
  CARD_BODY.appendChild(p);
}

function addPre(text) {
  const pre = document.createElement("pre");
  pre.textContent = text;
  CARD_BODY.appendChild(pre);
}

function addAction(action) {
  let el;
  if (action.href) {
    el = document.createElement("a");
    el.className = "sandbox-btn sandbox-btn-link";
    el.href = action.href;
    el.textContent = action.label;
  } else {
    el = document.createElement("button");
    el.type = "button";
    el.className = "sandbox-btn";
    el.textContent = action.label;
    el.addEventListener("click", action.onClick);
  }
  if (action.primary) el.classList.add("sandbox-btn-primary");
  CARD_ACTIONS.appendChild(el);
}

function showCard({ reason, title, body, actions, blocking }) {
  state.reason = reason;
  syncState();
  CARD.dataset.reason = reason;
  CARD_TITLE.textContent = title;
  CARD_BODY.replaceChildren();
  CARD_ACTIONS.replaceChildren();

  for (const item of body) {
    if (typeof item === "string") {
      addParagraph(item);
    } else if (item.pre !== undefined) {
      addPre(item.pre);
    } else if (item.muted !== undefined) {
      addParagraph(item.muted, "card-muted");
    }
  }
  for (const action of actions || []) {
    addAction(action);
  }

  CARD.hidden = false;
  MAIN.classList.toggle("is-blocked", Boolean(blocking));
}

function closeCard() {
  CARD.hidden = true;
  CARD.dataset.reason = "";
  state.reason = null;
  syncState();
  MAIN.classList.remove("is-blocked");
  focusTerminal();
}

function reload() {
  location.reload();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function writeShell(text) {
  if (!shell || !shellAlive) return Promise.reject(new Error("终端还没有就绪"));
  if (diag) diagLogWrite(text);
  return new Promise((resolve, reject) => {
    if (!shellQueue) shellQueue = { texts: [], resolvers: [], rejecters: [] };
    shellQueue.texts.push(String(text));
    shellQueue.resolvers.push(resolve);
    shellQueue.rejecters.push(reject);
    if (!shellWriting) queueMicrotask(flushShellQueue);
  });
}

function flushShellQueue() {
  if (shellWriting) return;
  const batch = shellQueue;
  if (!batch || !batch.texts.length) return;
  shellQueue = null;
  if (!shellAlive || shellExitShown) {
    // 注意：这里 shellQueue 已置空，必须直接结算当前 batch，不能再去读 shellQueue。
    settleBatch(batch, new Error("shell 已退出，输入未送达"));
    return;
  }
  const text = batch.texts.join("");
  shellWriting = true;
  const finish = () => {
    shellWriting = false;
    try {
      if (shellQueue) flushShellQueue();
    } catch (err) {
      console.error("[sandbox] 继续写入队列失败", err);
    }
  };
  const resolveAll = () => {
    batch.resolvers.forEach((resolve) => {
      try {
        resolve();
      } catch (err) {
        console.error("[sandbox] 写入完成回调失败", err);
      }
    });
  };
  const rejectAll = (err) => {
    try {
      reportShellWriteError(err);
    } catch (reportErr) {
      console.error("[sandbox] 上报写入错误失败", reportErr);
    }
    batch.rejecters.forEach((reject) => {
      try {
        reject(err);
      } catch (rejectErr) {
        console.error("[sandbox] 写入拒绝回调失败", rejectErr);
      }
    });
  };
  let pending;
  try {
    pending = shell.write(text);
  } catch (err) {
    pending = Promise.reject(err);
  }
  // 收尾必须走 finally 语义：即使 resolve/reject/report 抛异常，也要复位 shellWriting 并继续 flush。
  Promise.resolve(pending).then(resolveAll, rejectAll).then(finish, finish);
}

function settleBatch(batch, err) {
  if (!batch) return;
  batch.rejecters.forEach((reject) => {
    try {
      reject(err);
    } catch (rejectErr) {
      console.error("[sandbox] 清理写队列时拒绝回调失败", rejectErr);
    }
  });
}

function settleShellQueue(err) {
  const batch = shellQueue;
  shellQueue = null;
  shellWriting = false;
  settleBatch(batch, err);
}

function reportShellWriteError(err) {
  if (shellExitShown) {
    console.warn("[sandbox] shell 已退出，忽略一次写入错误：", errorSummary(err));
    return;
  }
  const message = "终端写入失败：" + errorSummary(err);
  state.error = message;
  syncState();
  console.error("[sandbox] " + message, err);
  if (state.stage === "ready" || state.stage === "booting") {
    showNotice("写入终端失败，可能有按键没有送达。若输入异常，请点“重启干净环境”。", "error");
  }
}

const STOP_TIMEOUT_MS = 60000;

function shellQuote(text) {
  return "'" + String(text).replace(/'/g, "'\\''") + "'";
}

function commandToken() {
  const bytes = new Uint8Array(8);
  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function releaseEchoFilter() {
  const filter = echoFilter;
  if (!filter) return;
  echoFilter = null;
  if (filter.buffer && filter.buffer.indexOf(filter.token) === -1 && filter.buffer.indexOf("stty") === -1) {
    term.write(filter.buffer);
  }
  filter.buffer = "";
}

function handleLiveText(text) {
  if (stripSetupLeadingEol) {
    let start = 0;
    while (start < text.length && (text[start] === "\r" || text[start] === "\n")) start += 1;
    if (start >= text.length) return;
    text = text.slice(start);
    stripSetupLeadingEol = false;
  }
  if (!echoFilter) {
    term.write(text);
    return;
  }
  const filter = echoFilter;
  filter.buffer += text;
  for (;;) {
    const nl = filter.buffer.indexOf("\n");
    if (nl === -1) return;
    const line = filter.buffer.slice(0, nl);
    const rest = filter.buffer.slice(nl + 1);
    filter.buffer = rest;
    if (line.indexOf(filter.token) !== -1) {
      filter.remaining -= 1;
      if (filter.remaining <= 0) {
        echoFilter = null;
        if (rest) term.write(rest);
        return;
      }
      continue;
    }
    term.write(line + "\n");
  }
}

function clearCommandWait(code, timeout) {
  const wait = commandWait;
  if (!wait) return;
  commandWait = null;
  clearTimeout(wait.timer);
  wait.resolve({ code, timeout: Boolean(timeout) });
}

function cleanupStatus(path) {
  if (!kernel) return;
  try {
    kernel.exec("rm", ["-f", path], { timeout: 3000 }).catch(() => {});
  } catch (err) {
    /* 清理失败不影响终端 */
  }
}

async function waitForPath(path, timeoutMs) {
  const deadline = performance.now() + timeoutMs;
  while (shellAlive && performance.now() < deadline) {
    let result = null;
    try {
      result = await kernel.exec("sh", ["-c", "test -f " + path], { timeout: 2000 });
    } catch (err) {
      result = null;
    }
    if (result && result.exitCode === 0) return true;
    await sleep(80);
  }
  return false;
}

function shellPtsPath() {
  if (!shell || shell.pts === undefined || shell.pts === null) return null;
  return "/dev/pts/" + shell.pts;
}

/**
 * 直接读 pty 设备标志，不依赖前台进程是否在消费 stdin。
 * 返回 { echo, icanon }，读不到 / 解析失败返回 null（未知）。
 * 注意：交互式 bash 的 readline 会把 pty 置成 `-icanon -icrnl -echo` 并自行负责回显，
 * 因此 `-icanon` 是正常编辑态，不能单看 echo 位就判定回显故障。
 */
async function readPtyFlags() {
  const dev = shellPtsPath();
  if (!dev || !kernel) {
    console.warn("[sandbox] 回显自检跳过：拿不到 pty 路径");
    return null;
  }
  let result;
  try {
    result = await kernel.exec("sh", ["-c", "stty -F " + dev + " -a"], { timeout: 3000 });
  } catch (err) {
    console.warn("[sandbox] 回显自检失败：读取 " + dev + " 时出错 " + errorSummary(err));
    return null;
  }
  const stdout = result && result.stdout !== undefined && result.stdout !== null ? String(result.stdout) : "";
  const stderr = result && result.stderr !== undefined && result.stderr !== null ? String(result.stderr) : "";
  if (!result || result.exitCode !== 0) {
    console.warn("[sandbox] 回显自检失败：stty -F " + dev + " exitCode=" + (result ? result.exitCode : "null") + " stderr=" + JSON.stringify(stderr.slice(0, 200)));
    return null;
  }
  const tokens = stdout.split(/\s+/);
  const hasEcho = tokens.indexOf("echo") !== -1;
  const hasNoEcho = tokens.indexOf("-echo") !== -1;
  const hasIcanon = tokens.indexOf("icanon") !== -1;
  const hasNoIcanon = tokens.indexOf("-icanon") !== -1;
  if ((!hasEcho && !hasNoEcho) || (!hasIcanon && !hasNoIcanon)) {
    console.warn("[sandbox] 回显自检失败：无法解析 stty 输出 " + JSON.stringify(stdout.slice(0, 200)));
    return null;
  }
  return {
    echo: hasEcho && !hasNoEcho,
    icanon: hasIcanon && !hasNoIcanon,
  };
}

/** 布尔视图：只关心 pty 的 ECHO 位（forceEchoOn 校验用）；完整标志见 readPtyFlags。 */
async function readEchoState() {
  const flags = await readPtyFlags();
  return flags === null ? null : flags.echo;
}

/** 回显兜底：直接对 pty 设备执行 stty，不经过当前前台进程的 stdin。 */
async function forceEchoOn() {
  const dev = shellPtsPath();
  if (!dev || !kernel) {
    console.warn("[sandbox] 回显恢复跳过：拿不到 pty 路径");
    return false;
  }
  let result;
  try {
    result = await kernel.exec("stty", ["-F", dev, "echo"], { timeout: 3000 });
  } catch (err) {
    console.warn("[sandbox] 回显恢复失败：stty -F " + dev + " 出错 " + errorSummary(err));
    return false;
  }
  const stderr = result && result.stderr !== undefined && result.stderr !== null ? String(result.stderr) : "";
  if (!result || result.exitCode !== 0) {
    console.warn("[sandbox] 回显恢复失败：stty -F " + dev + " exitCode=" + (result ? result.exitCode : "null") + " stderr=" + JSON.stringify(stderr.slice(0, 200)));
    return false;
  }
  return (await readEchoState()) === true;
}

/**
 * 回显自检：只有「规范模式读入却看不见回显」（ECHO 关 且 ICANON 开，真故障）时才兜底恢复。
 * 读到 `-icanon`（readline 编辑态）一律视为正常，不对 pty 做任何 stty 写入、不弹恢复提示。
 * 返回三态：
 *   true  正常（+echo 规范模式，或 -icanon 的 readline 编辑态）；
 *   false 仍异常（真故障且 forceEchoOn 恢复失败）；
 *   null  未知（拿不到 / 解析不了 pty 标志）。
 */
async function ensureEchoOn(reason, notifyUnknown, quietRestore) {
  if (!shell || !kernel || !shellAlive) return null;
  const before = await readPtyFlags();
  if (before === null) {
    if (notifyUnknown && !echoUnknownNoticeShown) {
      echoUnknownNoticeShown = true;
      showNotice("暂时无法确认终端回显状态。若敲键看不见，请刷新页面或点“重启干净环境”。", "info");
    }
    return null;
  }
  if (!before.icanon) return true;
  if (before.echo) return true;
  const ok = await forceEchoOn();
  if (ok) {
    console.warn("[sandbox] 回显曾被关闭，已自动恢复（" + reason + "）");
    // ?cmd= 流程会主动关回显再恢复：这是预期行为，不弹“异常”提示。提示条出现会改变
    // 终端高度并触发 SIGWINCH，让 shell 在未换行输出处重绘提示符、擦掉刚打印的内容。
    if (!quietRestore) {
      showNotice("检测到终端回显被关闭，已自动恢复。现在输入应当可以正常显示。", "info");
    }
  } else {
    showNotice("终端回显仍处于关闭状态，敲键可能看不见。请点“重启干净环境”恢复。", "error");
  }
  return ok;
}

async function disableEcho() {
  if (!shell || !shellAlive || !kernel) return false;
  const token = commandToken();
  const statusPath = "/tmp/.sandbox_echo_off_" + token;
  echoFilter = { token, buffer: "", remaining: 2 };
  writeShell("stty -echo; : > " + statusPath + "\n").catch(() => {});
  const ok = await waitForPath(statusPath, 5000);
  const deadline = performance.now() + 3000;
  while (echoFilter && performance.now() < deadline) await sleep(20);
  releaseEchoFilter();
  cleanupStatus(statusPath);
  return ok;
}

async function restoreEcho() {
  if (!shell || !shellAlive || !kernel) return false;
  const token = commandToken();
  const statusPath = "/tmp/.sandbox_echo_on_" + token;
  echoFilter = { token, buffer: "", remaining: 1 };
  writeShell("stty echo; : > " + statusPath + "\n").catch(() => {});
  await waitForPath(statusPath, 5000);
  await sleep(150);
  releaseEchoFilter();
  cleanupStatus(statusPath);
  // 前台进程若忽略 Ctrl+C/不消费 stdin，上面的恢复命令可能永远执行不到；
  // 这里直接对 pty 设备兜底，并校验实际标志位。
  return ensureEchoOn("恢复回显");
}

async function pollCommandStatus(wait) {
  while (commandWait === wait) {
    let result = null;
    try {
      result = await kernel.exec("sh", ["-c", "cat " + wait.statusPath + " 2>/dev/null"], { timeout: 5000 });
    } catch (err) {
      result = null;
    }
    if (commandWait !== wait) return;
    const text = result && result.stdout !== undefined && result.stdout !== null ? String(result.stdout).trim() : "";
    if (/^\d+$/.test(text)) {
      if (wait.echoStatusPath) {
        let echoResult = null;
        try {
          echoResult = await kernel.exec("sh", ["-c", "test -f " + wait.echoStatusPath], { timeout: 2000 });
        } catch (err) {
          echoResult = null;
        }
        if (!echoResult || echoResult.exitCode !== 0) {
          await sleep(100);
          continue;
        }
      }
      await sleep(120);
      if (commandWait !== wait) return;
      commandWait = null;
      clearTimeout(wait.timer);
      cleanupStatus(wait.statusPath);
      if (wait.echoStatusPath) cleanupStatus(wait.echoStatusPath);
      wait.resolve({ code: Number(text) });
      return;
    }
    await sleep(150);
  }
}

function runVisibleCommand(cmd, timeoutMs, restoreAtEnd) {
  const limit = timeoutMs || STOP_TIMEOUT_MS;
  return new Promise((resolve) => {
    if (!shell || !shellAlive || !kernel) {
      resolve({ code: "exit" });
      return;
    }
    // ?cmd= 只支持单行：换行/裸 CR/NUL 会破坏包装命令和 PS2 续行，统一清洗成空格。
    const clean = String(cmd).replace(/[\0\r\n]/g, " ");
    const token = commandToken();
    const statusPath = "/tmp/.sandbox_status_" + token;
    const echoStatusPath = restoreAtEnd ? "/tmp/.sandbox_echo_on_" + token : null;
    const statusVar = "__sb_" + token;
    let wrapper = "eval " + shellQuote(clean) + " </dev/null; " + statusVar + "=$?; printf '%s\\n' \"$" + statusVar + "\" > " + statusPath;
    if (echoStatusPath) wrapper += "; stty echo; : > " + echoStatusPath;
    const wait = { statusPath, echoStatusPath, timer: null, resolve };
    commandWait = wait;
    // 关闭回显期间命令本身不会被终端回显；这里主动换行，保证输出不会覆盖提示符所在行。
    term.write("\r\n");
    writeShell(wrapper + "\n").catch(() => {});
    wait.timer = setTimeout(() => {
      if (commandWait !== wait) return;
      commandWait = null;
      clearTimeout(wait.timer);
      term.write("\r\n[沙箱] 这条命令超过 " + Math.round(limit / 1000) + " 秒还没有结束，已把控制权交还。按 Ctrl+C 可以中断它。\r\n");
      writeShell("\u0003").catch(() => {});
      cleanupStatus(statusPath);
      if (echoStatusPath) cleanupStatus(echoStatusPath);
      resolve({ code: "timeout", timeout: true });
    }, limit);
    pollCommandStatus(wait);
  });
}

function shellExitDetail(result) {
  if (!result) return "";
  if (result.type === "exit") return "退出码 " + result.code;
  if (result.type === "signal") return "被信号 " + result.signal + " 终止";
  if (result.type === "lost") return "与内核的连接已断开";
  return "";
}

function handleShellEnd(result) {
  if (shellExitShown) return;
  shellExitShown = true;
  shellAlive = false;
  // 退出后不再把残留输入 flush 到已死的 shell，避免 EPIPE 噪声；等待者统一拒绝。
  settleShellQueue(new Error("shell 已退出，输入未送达"));
  clearCommandWait("exit");
  if (setupRun) {
    const run = setupRun;
    setupRun = null;
    run.done = true;
    if (run.timer) clearTimeout(run.timer);
    if (run.index < run.commands.length) {
      run.failures.push({ index: run.index, cmd: run.commands[run.index], code: "exit" });
    }
    run.resolve(run.failures);
  }

  const detail = shellExitDetail(result);
  state.error = "shell 已退出" + (detail ? "（" + detail + "）" : "");
  syncState();
  setStage("error", "终端已退出");
  showCard({
    reason: "error",
    title: "终端已经退出",
    blocking: true,
    body: [
      "你在终端里执行了 exit（或 shell 进程意外结束），这个交互会话已经结束。",
      detail ? { muted: detail } : { muted: "shell 进程已经结束。" },
      "点“重启干净环境”会重新加载页面，并在一个干净的系统里重新打开 shell；刚才创建的文件不会保留。"
    ],
    actions: [
      { label: "重启干净环境", onClick: reload, primary: true },
      { label: "返回教材目录", href: "index.html" }
    ]
  });
}

const DEFAULT_DISTRO_CHAIN = ["debian-tools", "debian", "alpine"];

function distroInfo(raw) {
  const value = raw || "debian-tools";
  if (value === "debian-tools") {
    return {
      key: "debian-tools",
      url: "assets/sandbox/distros/debian-tools.erofs",
      name: "Debian 13 · 含常用工具",
      title: "Linux 实验沙箱 · Debian 13（含常用工具）",
      runtimeHint: "命令在真 Linux（Debian 13 · 含 vim/git/python3/sqlite3/DuckDB）里执行",
      toolsHint: "默认镜像已装好 vim、git、python3、sqlite3、iproute2、DuckDB CLI 与 Python duckdb 模块（无 pandas）等工具，不需要再 apt-get install",
      license: "Debian 13 用户空间（含 vim/git/python3/sqlite3 等工具，含 GPL 组件）",
      hasTools: true
    };
  }
  if (value === "debian") {
    return {
      key: "debian",
      url: "assets/sandbox/distros/debian.erofs",
      name: "Debian 13 · 官方镜像",
      title: "Linux 实验沙箱 · Debian 13（官方镜像）",
      runtimeHint: "命令在真 Linux（Debian 13 · 官方镜像）里执行",
      toolsHint: "官方镜像没有 vim/git/python3/sqlite3；需要时联网后 sudo apt-get install -y 对应软件",
      license: "Debian 13 官方用户空间（含 GPL 组件）",
      hasTools: false
    };
  }
  if (value === "alpine") {
    return {
      key: "alpine",
      url: "assets/sandbox/distros/alpine.erofs",
      name: "Alpine · 精简镜像",
      title: "Linux 实验沙箱 · Alpine Linux",
      runtimeHint: "命令在真 Alpine Linux（精简镜像）里执行",
      toolsHint: "Alpine 只带少量命令，部分实验需要先安装软件",
      license: "Alpine 用户空间（精简，含 GPL 组件）",
      hasTools: false
    };
  }
  return {
    key: "custom",
    url: value,
    name: "自定义镜像",
    title: "Linux 实验沙箱 · 自定义镜像",
    runtimeHint: "命令在自定义镜像里执行",
    toolsHint: "是否装有 vim/git/python3/sqlite3 取决于镜像内容",
    license: "自定义用户空间",
    hasTools: null
  };
}

async function resolveDistro(raw) {
  if (raw) {
    const info = distroInfo(raw);
    const probe = await probeImage(info.url);
    return {
      info,
      ok: probe.ok,
      explicit: true,
      tried: [{ name: info.name, url: info.url, ok: probe.ok, status: probe.status, reason: probe.reason, method: probe.method }]
    };
  }

  const tried = [];
  for (const key of DEFAULT_DISTRO_CHAIN) {
    const info = distroInfo(key);
    const probe = await probeImage(info.url);
    tried.push({ name: info.name, url: info.url, ok: probe.ok, status: probe.status, reason: probe.reason, method: probe.method });
    if (probe.ok) {
      return { info, ok: true, explicit: false, tried };
    }
  }
  return { info: distroInfo("debian-tools"), ok: false, explicit: false, tried };
}

function updateDistroUi(distro) {
  TITLE_EL.textContent = distro.title;
  document.title = distro.title + " - Linux操作系统与数据库教材";
  if (RUNTIME_HINT) RUNTIME_HINT.textContent = distro.runtimeHint;
  if (TOOLS_HINT) TOOLS_HINT.textContent = distro.toolsHint;
  if (LICENSE_DISTRO) LICENSE_DISTRO.textContent = distro.license;
}

function updateMissingDistroUi() {
  TITLE_EL.textContent = "Linux 实验沙箱 · 需要下载镜像";
  document.title = "Linux 实验沙箱 · 需要下载镜像 - Linux操作系统与数据库教材";
  if (RUNTIME_HINT) RUNTIME_HINT.textContent = "尚未启动 Linux：缺少系统镜像";
  if (TOOLS_HINT) TOOLS_HINT.textContent = "运行 tools/fetch-image.sh 下载默认镜像";
  if (LICENSE_DISTRO) LICENSE_DISTRO.textContent = "镜像尚未下载";
}

function showFileCard() {
  setStage("blocked", "需要处理");
  showCard({
    reason: "file",
    title: "这一步需要一个小型本地服务器",
    blocking: true,
    body: [
      "沙箱里的 Linux 需要浏览器提供 SharedArrayBuffer，而浏览器只在 http://127.0.0.1 这类“安全且同源隔离”的页面里开放它。直接双击 HTML（file://）时，内核文件既读不到，也拿不到共享内存，所以这里不启动终端。",
      "在仓库根目录运行下面任意一条（有 Python 用第一行，只有 Perl 也行，macOS 自带 Perl）：",
      { pre: "python3 tools/serve.py\nperl tools/serve.pl" },
      "然后在浏览器打开 http://127.0.0.1:8766/sandbox.html。",
      "macOS：双击仓库里的 tools/启动沙箱.command；Windows：双击 tools/启动沙箱.bat。脚本会检查镜像、启动服务器并自动打开本页。",
      { muted: "如果你只是想读教材：关掉这个页面即可。每一节的命令与输出在正文里都有完整文字说明，不需要沙箱也能学。" }
    ],
    actions: [
      { label: "返回教材目录", href: "index.html", primary: true },
      { label: "重新加载", onClick: reload }
    ]
  });
}

function showJspiCard() {
  setStage("blocked", "需要处理");
  showCard({
    reason: "jspi",
    title: "这个浏览器还不支持运行内核所需的 JSPI",
    blocking: true,
    body: [
      "unkernel 需要浏览器的 JavaScript Promise Integration（JSPI）才能把 Linux 内核跑在 WebAssembly 里。这个浏览器目前没有提供 WebAssembly.Suspending / WebAssembly.promising。",
      "请升级到 Chrome/Edge 137+、Firefox 153+ 或 Safari 27+，然后重新打开本页。",
      "如果浏览器已经是最新版，请确认地址是启动脚本给出的 http://127.0.0.1:8766/...，而不是 file://，并用 tools/启动沙箱.command 或 tools/启动沙箱.bat 启动。",
      { muted: "在升级浏览器之前，正文里的命令、输出和讲解仍然可以照常阅读。" }
    ],
    actions: [
      { label: "已升级，重新加载", onClick: reload, primary: true },
      { label: "返回教材目录", href: "index.html" }
    ]
  });
}

function showImageCard(distro, tried, explicit) {
  setStage("blocked", "需要处理");
  const body = [];
  if (explicit) {
    body.push("你指定的镜像 " + distro.url + " 不可用，内核无法启动。");
  } else {
    body.push("默认会依次尝试 debian-tools.erofs、debian.erofs、alpine.erofs，但本地一个可用镜像都没有找到。");
    body.push("探测结果：");
    body.push({
      pre: (tried || []).map((item) => {
        if (item.ok) return "OK       " + item.url;
        let why = "失败";
        if (item.reason === "timeout") why = "探测超时";
        else if (item.reason === "get-timeout") why = "GET 探测超时";
        else if (item.reason === "network") why = "网络异常";
        else if (item.status) why = "HTTP " + item.status;
        return "缺失     " + item.url + "（" + why + "）";
      }).join("\n")
    });
  }
  body.push("在仓库根目录运行：");
  body.push({ pre: "bash tools/fetch-image.sh" });
  body.push("默认会下载 debian-tools.erofs（约 149 MB，含 vim/git/python3/sqlite3/DuckDB 等工具）；如果该源不可用，会自动回落到官方 debian.erofs（约 78 MB）。两个镜像都会做 sha256 校验。");
  body.push("国内网络可以换源：SANDBOX_IMAGE_BASE 只作用于 debian-tools，UNKERNEL_MIRROR 只作用于官方 debian。");
  body.push("想先用小镜像确认环境：bash tools/fetch-image.sh alpine（约 4 MB），然后在地址后加 ?distro=alpine。Alpine 功能较少，只适合先跑通终端。");
  body.push({ muted: "第 5/6/7/10 章（Git / Vim / 网络 / 数据库）建议使用 debian-tools；官方 debian 镜像需要联网后 apt-get install 对应软件。也可以直接双击 tools/启动沙箱.command 或 tools/启动沙箱.bat。" });
  showCard({
    reason: "image",
    title: "本地还没有可用的系统镜像",
    blocking: true,
    body,
    actions: [
      { label: "已下载，重新加载", onClick: reload, primary: true },
      { label: "返回教材目录", href: "index.html" }
    ]
  });
}

function showNetCard() {
  showCard({
    reason: "net",
    title: "连不上官方 Wisp 网络服务，已改为离线启动",
    blocking: false,
    body: [
      "终端可以正常敲命令，也能做文件、管道、权限等本地实验；但 apt-get install、curl 外网地址这类需要联网的操作会失败。",
      "需要联网时，检查网络或代理后点“重启干净环境”；如果这一节本来就不需要联网，直接继续即可。"
    ],
    actions: [
      { label: "继续使用", onClick: closeCard, primary: true },
      { label: "重启干净环境", onClick: reload }
    ]
  });
}

function showKernelError(message) {
  state.error = message;
  syncState();
  setStage("error", "失败");
  showCard({
    reason: "error",
    title: "内核没能启动",
    blocking: true,
    body: [
      "启动过程中出现了下面的错误。可以先点“重启干净环境”再试一次；如果反复失败，请把错误摘要和浏览器版本一起反馈。",
      { pre: message }
    ],
    actions: [
      { label: "重启干净环境", onClick: reload, primary: true },
      { label: "返回教材目录", href: "index.html" }
    ]
  });
}

function showSetupFailure(failures, caseDef) {
  const first = failures[0];
  const body = [
    "案例「" + caseDef.title + "」已经打开，但初始化时有命令没有成功。终端仍然可以继续使用，失败的那一步留下的文件可能不完整。"
  ];
  for (const failure of failures) {
    const code = failure.code === "timeout" ? "等待超时（20 秒）" : "退出码 " + failure.code;
    body.push("第 " + (failure.index + 1) + " 步，命令：" );
    body.push({ pre: failure.cmd });
    body.push({ muted: code });
  }
  if (first.code === "timeout") {
    body.push("超时通常说明命令进入了交互界面或一直在等输入；可以直接在终端里按 Ctrl+C 退出，或点“重启干净环境”。");
  } else {
    body.push("常见原因是磁盘空间不足、路径写错，或镜像里没有某个命令。可以先在终端里手动重跑那条命令看完整报错。");
  }
  showCard({
    reason: "error",
    title: "案例初始化有一步没成功",
    blocking: false,
    body,
    actions: [
      { label: "继续使用终端", onClick: closeCard, primary: true },
      { label: "重启干净环境", onClick: reload }
    ]
  });
}

function showUnknownCase(caseId) {
  const ids = (window.SANDBOX_CASES || []).map((item) => item.id + "  " + item.title).join("\n");
  showCard({
    reason: "error",
    title: "找不到案例 " + caseId,
    blocking: false,
    body: [
      "地址里的 ?case= 值不在 cases.js 中。可以直接在终端里做实验，或者改用下面列出的案例 id。",
      { pre: ids || "（cases.js 没有加载成功）" }
    ],
    actions: [
      { label: "继续使用终端", onClick: closeCard, primary: true },
      { label: "重启干净环境", onClick: reload }
    ]
  });
}

function readThemeColor(name) {
  const theme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || TERM_THEME_FALLBACK[theme][name] || "";
}

// 只在 CSS 变量缺失时使用：按主题各存一份，深色下不会回落到浅色值。
const TERM_THEME_FALLBACK = {
  light: {
    "--sb-term-bg": "#fbfaf6",
    "--sb-term-fg": "#1f2933",
    "--sb-term-cursor": "#1668c1",
    "--sb-term-selection": "#cfe2fb"
  },
  dark: {
    "--sb-term-bg": "#0b0d10",
    "--sb-term-fg": "#e6e8eb",
    "--sb-term-cursor": "#7cc4ff",
    "--sb-term-selection": "#2e4a66"
  }
};

// xterm 的 16 色 ANSI 调色板：两套主题都显式写死，不依赖 xterm 默认的 tango 色。
// 浅色每个颜色对 --sb-term-bg #fbfaf6 的对比度均 ≥ 4.5:1（见本轮自验表格）。
const ANSI_LIGHT = {
  black: "#1f2933",
  red: "#a8231a",
  green: "#1a6b3f",
  yellow: "#7a5200",
  blue: "#12559c",
  magenta: "#7b2d8e",
  cyan: "#0d5f6b",
  white: "#666f7c",
  brightBlack: "#4a5560",
  brightRed: "#c62828",
  brightGreen: "#146c33",
  brightYellow: "#6b4a00",
  brightBlue: "#0f5fb0",
  brightMagenta: "#8e2b8e",
  brightCyan: "#0a6b78",
  brightWhite: "#5d6672"
};

// 深色对 --sb-term-bg #0b0d10 的对比度均 ≥ 4.4:1。
const ANSI_DARK = {
  black: "#a9b1bb",
  red: "#ff8b80",
  green: "#7ee08a",
  yellow: "#f2cd6b",
  blue: "#79b8ff",
  magenta: "#e6a2f0",
  cyan: "#63d9e8",
  white: "#e6e8eb",
  brightBlack: "#727e8b",
  brightRed: "#ff6b5e",
  brightGreen: "#4ad66d",
  brightYellow: "#e8b24a",
  brightBlue: "#4a9eff",
  brightMagenta: "#d677e6",
  brightCyan: "#33c9d6",
  brightWhite: "#ffffff"
};

// ANSI 16 色（xterm 主题对象与 wterm 的 --term-color-N 共用这一份来源）。
const ANSI_ORDER = [
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow",
  "brightBlue", "brightMagenta", "brightCyan", "brightWhite"
];

function currentAnsiPalette() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? ANSI_DARK : ANSI_LIGHT;
}

function initXtermTerminal() {
  const ansi = currentAnsiPalette();
  term = new Terminal({
    fontSize: 13,
    fontFamily: '"SFMono-Regular", "Fira Code", "JetBrains Mono", Consolas, "Liberation Mono", Menlo, monospace',
    cursorBlink: true,
    convertEol: false,
    scrollback: 5000,
    // 背景/前景/光标来自 CSS 主题变量，ANSI 16 色来自上面写死的两套调色板。
    theme: Object.assign({
      background: readThemeColor("--sb-term-bg"),
      foreground: readThemeColor("--sb-term-fg"),
      cursor: readThemeColor("--sb-term-cursor"),
      selectionBackground: readThemeColor("--sb-term-selection")
    }, ansi)
  });
  fit = new FitAddon.FitAddon();
  term.open(TERMINAL_EL);
  // FitAddon 必须先 activate（loadAddon）才绑定终端实例；否则 fit.fit() 是空操作，
  // 网格永远停在 80×24，容器/窗口变化都不会生效。
  term.loadAddon(fit);
  fit.fit();
  focusTerminal();

  // 输入法（IME）组合态补偿：中文拼音输入法下 keydown 带 keyCode=229、且没有 keypress，
  // xterm 因此一个字节也不发；Space/Enter 还会被输入法拿去选候选，整条命令被吞。
  // 这里在组合态按 keydown 的 event.key 补发单字符（一次按键一个字节），
  // 并在 compositionend 时按「本次组合是否已补发」决定提交文本，避免双发。
  term.attachCustomKeyEventHandler(imeKeyDown);
  window.addEventListener("compositionstart", imeCompositionStart, true);
  window.addEventListener("compositionupdate", imeCompositionUpdate, true);
  window.addEventListener("compositionend", imeCompositionEnd, true);
  window.addEventListener("input", imeInput, true);
  window.addEventListener("blur", imeWindowBlur, true);

  TERMINAL_EL.addEventListener("compositionstart", () => {
    if (state.stage !== "ready" || imeHintShown) return;
    imeHintShown = true;
    showNotice("检测到输入法正在组合输入：现在组合态下的按键会自动按英文原样上屏（一次按键一个字节），不必先切换输入法；中文候选词不会自动送进终端，要输入中文命令时再切换输入法。", "warn");
  }, true);

  const observer = new ResizeObserver(() => {
    xtermFitAndResize();
  });
  observer.observe(TERMINAL_EL);
  window.addEventListener("resize", xtermFitAndResize);
}

// wterm 适配层：共享逻辑只用到 write/reset/focus/cols/rows/onData 这几个成员。
function wtermWrite(text) {
  const value = String(text);
  if (!value) return;
  if (!wtermReady) {
    wtermEarly.push(value);
    return;
  }
  wterm.write(value);
}

const wtermAdapter = {
  get cols() {
    return wterm ? wterm.cols : 80;
  },
  get rows() {
    return wterm ? wterm.rows : 24;
  },
  write(text) {
    wtermWrite(text);
  },
  reset() {
    // wterm 没有公开 reset()：RIS 复位 + 清滚动区/清屏/回家，语义对齐 xterm 的 reset()。
    wtermWrite("\x1bc\x1b[3J\x1b[2J\x1b[H");
  },
  focus() {
    if (wterm) wterm.focus();
  },
  // xterm 的 input(data, wasUserInput) 会走 onData 通路（即 handleTermData）；wterm 没有
  // 公开 API，这里直接调同一个 handler，保证 sendImeData 在两种终端上语义一致。
  input(data) {
    handleTermData(data);
  },
  // 共享接线统一用 term.onData(fn)；wterm 的 onData 是可写实例属性。
  onData(handler) {
    if (wterm) wterm.onData = handler;
    else wtermPendingOnData = handler;
  }
};

/** 尺寸变化后同步 shell：cols/rows 任一变化就立即生效，与 xterm 路径语义一致。 */
function applyShellResize(cols, rows) {
  if (!shell || !shellAlive) return;
  if (cols === shellCols && rows === shellRows) return;
  shellCols = cols;
  shellRows = rows;
  try {
    shell.resize(cols, rows);
  } catch (err) {
    /* 忽略 resize 失败 */
  }
}

async function initWtermTerminal() {
  // 字号/行高只由 CSS 定义（sandbox.css 的 --term-font-size / --term-row-height），这里不再覆盖。
  const style = TERMINAL_EL.style;
  // 主题色：前景/背景/光标/选区走 CSS 变量（见 sandbox.css），ANSI 16 色用与 xterm 相同的常量。
  const ansi = currentAnsiPalette();
  ANSI_ORDER.forEach((name, index) => {
    style.setProperty("--term-color-" + index, ansi[name]);
  });

  const moduleUrl = new URL("assets/sandbox/wterm/bundle.mjs", document.baseURI).href;
  const { WTerm } = await import(moduleUrl);
  const instance = new WTerm(TERMINAL_EL, {
    scrollbackLines: 5000,
    autoResize: true,
    cursorBlink: true,
    renderer: "dom",
    announceOutput: false
  });
  // 先挂 onResize：init() 内如果因容器尺寸改变了 cols/rows 也会回调（此时 shell 还没起，不会误调）。
  instance.onResize = (cols, rows) => applyShellResize(cols, rows);
  await instance.init();
  wterm = instance;
  wtermReady = true;

  const early = wtermEarly;
  wtermEarly = [];
  for (const text of early) wtermWrite(text);
  if (wtermPendingOnData) {
    instance.onData = wtermPendingOnData;
    wtermPendingOnData = null;
  }
  focusTerminal();

  // Safari 空 compositionend 补偿：在 #terminal 上以 capture 阶段监听，早于 wterm 在
  // textarea 上的 target 阶段 handleCompositionEnd，因此提交前还能读到库尚未
  // resetInputValue() 的 textarea.value。仅 wterm 模式注册，xterm 路径行为不变。
  TERMINAL_EL.addEventListener("compositionstart", wtermEmptyCommitStart, true);
  TERMINAL_EL.addEventListener("compositionupdate", wtermEmptyCommitUpdate, true);
  TERMINAL_EL.addEventListener("compositionend", wtermEmptyCommitEnd, true);
  // 组合中按 Escape 取消：capture 阶段先于库与 compositionend 记下这个一次性状态位。
  TERMINAL_EL.addEventListener("keydown", wtermEmptyCommitKeydown, true);

  // 容器尺寸变化由库自带的 autoResize（ResizeObserver 观察容器 + 字号探针，含
  // visualViewport/滚动条处理）负责 fit，变化时经 instance.onResize → applyShellResize
  // 同步 shell。这里不再额外挂观察者，避免重复 fit/shell.resize。
}

/** wterm 空状态：新一轮组合从 0 开始，清掉上一轮的 update 文本与已提交标记。 */
function wtermEmptyCommitStart(event) {
  if (!isTerminalTextarea(event.target)) return;
  wtermCompositionText = "";
  wtermCommitHandled = false;
  wtermComposing = true;
  wtermCompositionCancelled = false;
}

/** 组合中按 Escape：记下「本轮组合已被取消」，compositionend 补偿不得再发字节。 */
function wtermEmptyCommitKeydown(event) {
  if (!isTerminalTextarea(event.target)) return;
  if (event.key !== "Escape") return;
  if (event.isComposing === true || wtermComposing) wtermCompositionCancelled = true;
}

function wtermEmptyCommitUpdate(event) {
  if (!isTerminalTextarea(event.target)) return;
  wtermCompositionText = typeof event.data === "string" ? event.data : "";
}

/**
 * wterm 的 handleCompositionEnd 只在 e.data 非空时 onData，空串会丢掉整段候选。
 * 这里只补 data 为空的形态：优先取 textarea.value（此刻库还没 resetInputValue），
 * 为空再回退最后一次 compositionupdate 的 data；两者都没有时一个字节也不发。
 * 拿到文本时走既有输入通路（sendImeData → handleTermData → FIFO 写队列）。
 */
function wtermEmptyCommitEnd(event) {
  if (!isTerminalTextarea(event.target)) return;
  const updateText = wtermCompositionText;
  wtermCompositionText = "";
  const cancelled = wtermCompositionCancelled;
  wtermCompositionCancelled = false;
  wtermComposing = false;
  // 组合中失焦（textarea.blur()）：浏览器已取消组合，绝不能把 preedit 当提交写进 shell。
  if (document.activeElement !== event.target) return;
  if (cancelled) return;
  if (wtermCommitHandled) return;
  if (event.data) {
    // 非空 data 由 wterm 自己提交，本补偿不得再发（也不许重复补偿）。
    wtermCommitHandled = true;
    return;
  }
  let text = typeof event.target.value === "string" ? event.target.value : "";
  // pointer: coarse 下 wterm 用零宽空格占位空闲态，它不用户输入，视为空文本。
  if (text === "\u200B") text = "";
  if (!text) text = updateText;
  // 空 data 且完全没有 preedit：不发任何字节。
  if (!text) return;
  wtermCommitHandled = true;
  sendImeData(text);
}

async function initTerminal() {
  if (TERM_KIND === "xterm") {
    initXtermTerminal();
    return;
  }
  term = wtermAdapter;
  await initWtermTerminal();
}

function isTerminalTextarea(node) {
  return !!(node && node.tagName === "TEXTAREA" && TERMINAL_EL.contains(node));
}

/** 把 IME 组合态识别出的数据交给 xterm 的 onData 通路（与正常按键完全同一条写队列）。 */
function sendImeData(data) {
  if (!term || !data) return;
  term.input(data, true);
}

/** 组合态 Ctrl + 字母 → 控制字节 0x01..0x1a；其余 Ctrl 组合返回空串（不补发）。 */
function imeControlData(key) {
  if (typeof key !== "string" || key.length !== 1) return "";
  const code = key.toLowerCase().charCodeAt(0);
  return code >= 0x61 && code <= 0x7a ? String.fromCharCode(code - 0x60) : "";
}

/** 纯 ASCII 可见字符（每字符码位 0x20–0x7E）：只有这种组合文本才能可靠地按前缀去重。 */
function imeIsPlainAscii(text) {
  if (typeof text !== "string" || !text) return false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) return false;
  }
  return true;
}

/** 组合态按键取值：可打印 ASCII 单字符 / Enter / Backspace；其余返回空串（不补发）。 */
function imeKeyData(event) {
  const key = event.key;
  if (key === "Enter") return "\r";
  if (key === "Backspace") return "\x7f";
  if (typeof key !== "string" || key.length !== 1) return "";
  const code = key.charCodeAt(0);
  return code >= 0x20 && code <= 0x7e ? key : "";
}

/**
 * xterm 键盘钩子。只在组合态（isComposing 或 keyCode===229）接管；
 * 其余按键返回 true，完全走 xterm 原有通路（英文输入法行为不变）。
 * 必须只处理 keydown：xterm 的 keyup/keypress 也会调用本钩子。
 */
function imeKeyDown(event) {
  if (event.type === "keyup") {
    // 不可读 229 keydown 等待的 input 事件若没等到（输入法改走组合事件），不要留到下一次按键。
    imePendingTextInput = false;
    return true;
  }
  if (event.type === "keypress") {
    // 只拦组合态 keypress（keyCode===229）与不可读 229 keydown 的默认文本插入，
    // 其余 keypress 必须放行：英文 ABC 输入源下 Shift+字母的 keypress 是大写 A–Z 的唯一路径。
    return !(event.keyCode === 229 || imePendingTextInput);
  }
  if (event.type !== "keydown") return true;
  // 任何新的 keydown 都不能沿用上一轮的首键 pending 与一次性吞事件标记。
  imePendingKey = null;
  imeSwallowInput = false;
  // 组合中按 Escape 取消：必须早于下面的 isComposing 早退判断（浏览器未必把
  // 组合态写进合成事件的 isComposing），并吞掉按键，不让它变成 xterm 的 ESC 字节。
  if (event.key === "Escape" && (event.isComposing === true || imeComposing)) {
    // Escape 取消组合：本次组合被取消，compositionend 不得再发任何字节。
    imeCancelled = true;
    return false;
  }
  if (event.isComposing !== true && event.keyCode !== 229) return true;
  // 组合态的修饰键组合不能当成字符补发：
  // ⌘/Alt 组合（含 ⌘V 粘贴）交给系统，一个字节都不补发；
  // Ctrl+A..Z 必须是控制字节 0x01..0x1a，不能混入字母。
  if (event.metaKey || event.altKey) {
    // 组合进行中按系统快捷键会带走组合：只记「被接管」，不碰已转发计数
    // （不产字节的修饰键不得让其后的合法提交被当成重复丢弃）。
    if (event.isComposing === true || imeComposing) imeTakenOver = true;
    return false;
  }
  if (event.ctrlKey) {
    const control = imeControlData(event.key);
    // Ctrl+V 是系统粘贴快捷键，必须 0 字节（同 ⌘V），不能当成 0x16 控制字节补发。
    if (control && control !== "\x16") sendImeData(control);
    // 组合进行中的 Ctrl 组合同样意味着本次组合被接管（同上，不计入 imeForwarded）。
    if (event.isComposing === true || imeComposing) imeTakenOver = true;
    return false;
  }
  const data = imeKeyData(event);
  if (data) {
    if (event.isComposing === true || imeComposing) {
      imeForwarded += 1;
      imeComposing = true;
    } else {
      // 组合开始前的那次可打印 229 keydown：记为单一 pending，由 compositionend 决策去重。
      imePendingKey = data;
    }
    sendImeData(data);
  } else if (event.keyCode === 229 && event.isComposing !== true) {
    // 无法识别的非组合态 229 keydown 不交还 xterm 的 229 补偿路径（_handleAnyTextareaChanges）：
    // 那条路径与浏览器的默认文本插入（xterm 的 _inputEvent）各写一次，同一次按键会变成
    // 两个字节。这里改为标记 pending，由 imeInput 把默认插入的文本只写一次。
    // 组合进行中（isComposing===true）的不可读 229 keydown 不置位：组合文本由浏览器
    // 的 composition 事件驱动，绝不能把 insertCompositionText 当成默认文本插入接管。
    // 代价：只改 textarea 值、既不发 composition 事件也不发 input 事件的输入法不再有字节。
    imePendingTextInput = true;
  }
  // 组合态其余按键一律不交给 xterm：它本来也产不出数据，交出去只会与补发重复。
  return false;
}

/** 窗口失焦会带走浏览器侧的组合：标记为被打断，下一次 compositionstart 从 0 重新计数。 */
function imeWindowBlur() {
  if (imeComposing) imeCancelled = true;
}

function imeCompositionStart(event) {
  if (!isTerminalTextarea(event.target)) return;
  if (imeComposing && imeCancelled) {
    // 组合已在途中被 Escape / window.blur 打断：计数与 pending 都属于旧组合，
    // 新组合必须从 0 重新计数，否则后续合法提交会被旧计数永久吞掉。
    imeForwarded = 0;
    imePendingKey = null;
    imeComposingText = "";
  } else if (!imeComposing) {
    imeComposingText = typeof event.data === "string" ? event.data : "";
  }
  // 否则为同一组合的重启：保留 imeForwarded 与 imeComposingText，同一个字符不再写第二次。
  imeComposing = true;
  imeTakenOver = false;
  imeCancelled = false;
  imePendingTextInput = false;
  imeSwallowInput = false;
}

function imeCompositionUpdate(event) {
  if (!isTerminalTextarea(event.target)) return;
  imeComposingText = typeof event.data === "string" ? event.data : "";
}

function imeCompositionEnd(event) {
  if (!isTerminalTextarea(event.target)) return;
  const forwarded = imeForwarded;
  const pending = imePendingKey;
  const composingText = imeComposingText;
  const takenOver = imeTakenOver;
  // 本组合是否已被取消（Escape / window.blur）：读一次即消费，状态复位后不再残留。
  const cancelled = imeCancelled;
  imeForwarded = 0;
  imeComposing = false;
  imePendingKey = null;
  imeComposingText = "";
  imePendingTextInput = false;
  imeTakenOver = false;
  imeCancelled = false;
  // 组合中失焦（textarea.blur()）：浏览器已取消组合，textarea 不再是活动元素，
  // 绝不能把 preedit 当提交写进 shell，也不做三源回退。
  if (document.activeElement !== event.target) {
    if (event.target.value) event.target.value = "";
    imeSwallowInput = true;
    return;
  }
  // 组合被 Escape 取消：同上，一个字节也不发（状态已复位，下一轮 compositionstart 从 0 计数）。
  if (cancelled) {
    if (event.target.value) event.target.value = "";
    imeSwallowInput = true;
    return;
  }
  // 提交文本取值：event.data 非空优先；否则回退本次组合最后一次 compositionupdate 的文本；
  // 仍为空再回退 compositionend 时刻的 textarea 值（真实 Safari 会出现 data="" 的形态）。
  // 例外：组合内发生过 Ctrl/Meta/Alt 接管时不得回退（那会把被取消的组合文本写进 shell）。
  let data = typeof event.data === "string" ? event.data : "";
  if (!data && !takenOver) data = composingText;
  if (!data && !takenOver && typeof event.target.value === "string") data = event.target.value;
  // 触屏零宽空格占位符不是用户输入，视为空文本（与 wterm 补偿一致）。
  if (data === "\u200B") data = "";
  // 决策顺序（不看时间）：
  //   1. 组合内已逐键转发过字符 → 提交文本丢弃；
  //   2. 提交文本与首键 pending 完全相等 → 首键字节已发，丢弃；
  //   3. 浏览器报告的本次组合文本以已发首键开头（组合文本吸收了首键）→ 只写
  //      提交文本去掉该首键后的部分（真实 Chrome 拼音的 compositionupdate 形态）；
  //   4. 提交文本恰好是「已发过的首键 + 浏览器报告的本次组合文本」（组合文本不含首键，
  //      但提交文本含）→ 只写组合文本部分；
  //   5. 其余 → 提交文本按 UTF-8 原样写一次（泄漏/取消组合后的合法提交不得丢字）。
  if (forwarded === 0 && data) {
    if (pending && data === pending) {
      // (2) 首键即本次提交，已发过，丢弃。
    } else if (
      pending && composingText &&
      imeIsPlainAscii(pending) && imeIsPlainAscii(composingText) &&
      composingText.startsWith(pending) && data.startsWith(pending)
    ) {
      // (3) 首键已发且被组合文本吸收，不能整段重写，也不能把首键当提交丢掉。
      // 只对纯 ASCII 成立：非 ASCII 的 composingText 以 pending 开头时无法区分
      // 「吸收」与「泄漏首键 + 无关提交」（41），交给 (4)/(5) 整段写。
      const rest = data.slice(pending.length);
      if (rest) sendImeData(rest);
    } else if (pending && data === pending + composingText) {
      // (4) 首键属于提交文本的前缀，但它已经发过；浏览器报告的组合文本尚未发过。
      sendImeData(composingText);
    } else {
      // (5) pending 是上一轮的泄漏或与本组合无关，提交文本必须原样写一次。
      sendImeData(data);
    }
  }
  // 清空 textarea，让 xterm 自己的 compositionend 提交路径拿到空串（不再重复写入）。
  if (event.target.value) event.target.value = "";
  // 结构性去重：同一次提交后面若紧跟一条 insertCompositionText / isComposing 的 input，
  // 它是同一次提交的重复，吞掉一次；标记由下一条 keydown 复位，不使用墙钟定时窗。
  imeSwallowInput = true;
}

function imeInput(event) {
  if (!isTerminalTextarea(event.target)) return;
  if (
    imePendingTextInput &&
    event.inputType === "insertText" &&
    typeof event.data === "string" &&
    event.data.length > 0 &&
    event.isComposing !== true
  ) {
    // 不可读 229 keydown 的默认文本插入：自己写一次并吞掉事件。
    // 只接管这一种可安全识别的形态；insertCompositionText 一律交回 xterm。
    imePendingTextInput = false;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.target.value) event.target.value = "";
    sendImeData(event.data);
    return;
  }
  if (!imeSwallowInput) return;
  if (event.inputType !== "insertCompositionText" && event.isComposing !== true) return;
  imeSwallowInput = false;
  // 这次 input 是刚被处理过的组合提交的重复，丢弃并且不让 textarea 残留旧值。
  event.stopImmediatePropagation();
  event.preventDefault();
  if (event.target.value) event.target.value = "";
}

function finishSetup(tail) {
  const run = setupRun;
  if (!run) return;
  setupRun = null;
  run.done = true;
  if (run.timer) clearTimeout(run.timer);
  // tail 仅由最后一步 marker 或空 setup 传入；超时路径不传，丢弃卡住步骤的缓冲输出。
  const keep = typeof tail === "string" ? tail : "";
  outputMode = "live";
  outputBuffer = "";
  stripSetupLeadingEol = true;
  if (term) {
    term.reset();
    focusTerminal();
    if (keep) handleLiveText(keep);
  }
  run.resolve(run.failures);
}

function sendSetupStep() {
  const run = setupRun;
  if (!run || run.done) return;
  if (run.index >= run.commands.length) {
    // 空 setup 传入当前缓冲（可能已含启动 shell 的提示符）；非空时 outputBuffer 已是最后一步的 tail。
    finishSetup(outputBuffer);
    return;
  }
  const cmd = run.commands[run.index];
  writeShell(cmd + "\n").catch(() => {});
  writeShell("printf '__SANDBOX_STEP_DONE__%s\\n' \"$?\"\n").catch(() => {});
  run.timer = setTimeout(() => {
    const current = setupRun;
    if (!current || current.done) return;
    current.failures.push({ index: current.index, cmd: current.commands[current.index], code: "timeout" });
    finishSetup();
  }, 20000);
}

function scanSetupBuffer() {
  const run = setupRun;
  if (!run) return;
  const match = outputBuffer.match(/__SANDBOX_STEP_DONE__(\d+)/);
  if (!match) {
    if (outputBuffer.length > 200000) outputBuffer = outputBuffer.slice(-4000);
    return;
  }
  if (run.timer) clearTimeout(run.timer);
  const code = Number(match[1]);
  if (code !== 0) {
    run.failures.push({ index: run.index, cmd: run.commands[run.index], code });
  }
  run.index += 1;
  // 最后一步保留 marker 之后的 tail（shell 自己的提示符可能同块到达），其余步骤继续清空。
  outputBuffer =
    run.index >= run.commands.length
      ? outputBuffer.slice(match.index + match[0].length)
      : "";
  sendSetupStep();
}

// 输出节流参数：每 16ms（一帧）或累计 256KiB 就让出一次主线程。
const OUTPUT_YIELD_MS = 16;
const OUTPUT_YIELD_BYTES = 256 * 1024;
// 共用一条 MessageChannel：setTimeout 在后台标签页会被节流到 1s，MessagePort 不会。
let yieldChannel = null;
let yieldResolvers = [];

function yieldToHost() {
  if (typeof MessageChannel !== "function") {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve) => {
    if (!yieldChannel) {
      yieldChannel = new MessageChannel();
      yieldChannel.port1.onmessage = () => {
        const pending = yieldResolvers;
        yieldResolvers = [];
        for (const fn of pending) fn();
      };
    }
    yieldResolvers.push(resolve);
    yieldChannel.port2.postMessage(0);
  });
}

/** 一段 shell 输出：诊断记录 + live/buffer 分流（与阶段一 pipeTo 内的逻辑一致）。 */
function deliverShellText(text) {
  if (!text) return;
  if (diag) diagLogEcho(text, outputMode);
  if (outputMode === "live") {
    handleLiveText(text);
  } else {
    outputBuffer += text;
    scanSetupBuffer();
  }
}

/** shell 输出泵：reader.read() 循环，按时间/字节节流。 */
async function pumpShellOutput(decoder) {
  const reader = shell.output.getReader();
  let bytesSinceYield = 0;
  let yieldedAt = performance.now();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (!value || !value.length) continue;
      bytesSinceYield += value.length;
      deliverShellText(decoder.decode(value, { stream: true }));
      if (
        bytesSinceYield >= OUTPUT_YIELD_BYTES ||
        performance.now() - yieldedAt >= OUTPUT_YIELD_MS
      ) {
        bytesSinceYield = 0;
        yieldedAt = performance.now();
        await yieldToHost();
      }
    }
    deliverShellText(decoder.decode());
  } finally {
    try {
      reader.releaseLock();
    } catch (err) {
      /* 已释放时忽略 */
    }
  }
}

/** wterm → shell 输入。不做本地回显：guest pty 的 echo 会经输出流回显，本地再写就双发。 */
function handleTermData(data) {
  if (diag) diagLogOnData(data);
  if (shellAlive) writeShell(data).catch(() => {});
}

function runCase(caseDef) {
  outputMode = "buffer";
  outputBuffer = "";
  return new Promise((resolve) => {
    setupRun = {
      commands: Array.isArray(caseDef.setup) ? caseDef.setup : [],
      index: 0,
      failures: [],
      timer: null,
      done: false,
      resolve
    };
    setStage("booting", "启动中 · 准备案例");
    sendSetupStep();
  });
}

function markReady(offline) {
  const parts = [offline ? "离线（可敲命令）" : "就绪"];
  if (!state.coi) parts.push("单核（性能受限）");
  setStage("ready", parts.join(" · "));
  focusTerminal();
}

function checkWisp(timeoutMs) {
  return new Promise((resolve) => {
    if (typeof WebSocket !== "function") {
      resolve(false);
      return;
    }
    let settled = false;
    let socket = null;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (socket) {
        try {
          socket.close();
        } catch (err) {
          /* 忽略关闭失败 */
        }
      }
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), timeoutMs || 4000);
    try {
      socket = new WebSocket("wss://wisp.unkernel.dev:6680/");
      socket.onopen = () => done(true);
      socket.onerror = () => done(false);
      socket.onclose = () => done(false);
    } catch (err) {
      done(false);
    }
  });
}

function probeTimeoutError(err) {
  return Boolean(err) && (err.name === "TimeoutError" || err.name === "AbortError");
}

async function probeImage(url) {
  const timeoutMs = 3000;

  // 只有明确的 200/206 才算存在。HEAD 超时直接判失败，避免慢服务器再拖一次 GET。
  try {
    const response = await fetch(url, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (response.status === 200 || response.status === 206) {
      return { ok: true, status: response.status, method: "HEAD", reason: null };
    }
  } catch (err) {
    if (probeTimeoutError(err)) {
      return { ok: false, status: null, method: "HEAD", reason: "timeout" };
    }
    // 网络异常也走下面的轻量 GET。
  }

  // 405、404、其它非 2xx 或 HEAD 网络异常：用 Range GET 再确认一次。
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-0" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs)
    });
    const status = response.status;
    const ok = status === 200 || status === 206;
    if (response.body) {
      try {
        await response.body.cancel();
      } catch (err) {
        /* 取消响应体失败不影响探测结果 */
      }
    }
    return {
      ok,
      status,
      method: "GET",
      reason: ok ? null : (status === 404 || status === 403 || status === 410 || status === 405 ? "missing" : "status")
    };
  } catch (err) {
    return {
      ok: false,
      status: null,
      method: "GET",
      reason: probeTimeoutError(err) ? "get-timeout" : "network"
    };
  }
}

/**
 * 教材沙箱身份配置：主机名成 `debian`、提示符成 `user@debian:~$`（用户名绿、路径蓝，$ 随身份）。
 * 必须在 spawn shell **之前** 完成：shell 是 login shell，bash 一启动就读 /etc/profile.d/*.sh，
 * 晚一步就会先闪一下镜像自带的 `~ ⇒`。任何一步失败只记一条 WARN，不阻塞启动，终端照常可用。
 */
async function configureGuestIdentity(vm) {
  const started = performance.now();
  const script = [
    // 不用 set -e：三步（/etc/hostname、hostname、/etc/hosts、PS1）必须互相独立降级——
    // 任何一步失败都不能拦住后面的 PS1 重写（否则提示符会退回镜像自带的 `~ ⇒`）。
    // 失败只累积 fail 标记并以非 0 退出码返回（page 侧记一条 WARN），stderr 里写明是哪一步。
    "fail=0",
    "printf 'debian\\n' > /etc/hostname || { echo 'hostname-file: 写 /etc/hostname 失败' >&2; fail=1; }",
    "hostname debian || { echo 'sethostname: hostname debian 失败' >&2; fail=1; }",
    // 幂等补 /etc/hosts：缺 `127.0.1.1 debian` 时 sudo 会报 unable to resolve host。
    // 先写临时文件、校验通过才用 cp 写回 /etc/hosts（cp 不先截断目标，失败时原文件一字不动）。
    "if [ -f /etc/hosts ]; then",
    "  grep -vE '^127\\.0\\.1\\.1([[:space:]]|$)' /etc/hosts > /tmp/hosts.sandbox || true",
    // 原文件末尾无换行时补一个，避免新行粘在最后一行后面。
    "  if [ -s /tmp/hosts.sandbox ] && [ -n \"$(tail -c 1 /tmp/hosts.sandbox)\" ]; then printf '\\n' >> /tmp/hosts.sandbox; fi",
    "  printf '127.0.1.1 debian\\n' >> /tmp/hosts.sandbox || { echo 'hosts-rewrite: 追加 127.0.1.1 debian 失败' >&2; fail=1; }",
    // 校验不仅要求非空、仍含 localhost，还要求新行真的追加上了（printf 失败不能静默产出缺 127.0.1.1 的版本）。
    "  if [ ! -s /tmp/hosts.sandbox ] || ! grep -q localhost /tmp/hosts.sandbox || ! grep -q '^127\\.0\\.1\\.1 debian$' /tmp/hosts.sandbox; then",
    "    echo 'hosts-rewrite: 校验失败（空 / 丢 localhost / 缺 127.0.1.1 debian），未改动 /etc/hosts' >&2",
    "    fail=1",
    "  elif ! cp /tmp/hosts.sandbox /etc/hosts; then",
    "    echo 'hosts-rewrite: 写 /etc/hosts 失败（原文件保留）' >&2",
    "    fail=1",
    "  fi",
    "  rm -f /tmp/hosts.sandbox",
    "fi",
    // locale：镜像默认是 C（LANG 空、LC_CTYPE=POSIX），readline 在非 UTF-8 下会把多字节字符
    // 拆成 `ESC + (字节 & 0x7F)` 的 meta 序列（`0xBD & 0x7F = '='` 命中 `\M-=`
    // = possible-completions），提交中文就变成列出全部候选。LC_ALL 优先于 LANG，两个都要显式设。
    // 整体覆盖写（幂等，不追加）。镜像里没有 /etc/default/locale，按「不存在就别造」不新建。
    "if ! cat > /etc/profile.d/sandbox-locale.sh <<'EOF'",
    "# 教材沙箱 locale：必须是 UTF-8，否则 readline 会把多字节字符拆成 meta 序列",
    "export LANG=C.UTF-8",
    "export LC_ALL=C.UTF-8",
    "EOF",
    "then",
    "  echo 'locale: 写 /etc/profile.d/sandbox-locale.sh 失败' >&2",
    "  fail=1",
    "fi",
    // 镜像自带的 kw-prompt.sh 只有 `~ ⇒`，整体重写成带用户名与主机名的常规提示符。
    // 放最后且不受前面失败影响：只要能写，提示符就是新的。
    "if ! cat > /etc/profile.d/kw-prompt.sh <<'EOF'",
    "# 教材沙箱提示符：user@debian:~$（用户名绿、路径蓝）",
    "PS1='\\[\\e[1;32m\\]\\u@\\h\\[\\e[0m\\]:\\[\\e[1;34m\\]\\w\\[\\e[0m\\]\\$ '",
    "EOF",
    "then",
    "  echo 'prompt: 写 /etc/profile.d/kw-prompt.sh 失败' >&2",
    "  fail=1",
    "fi",
    "exit $fail",
  ].join("\n") + "\n";
  // SDK 的 timeout 只约束「等 guest tty server 开会话」；脚本本身挂住的话 await 会永不返回，
  // 页面就卡在 booting。这里自己加一道运行期硬超时：signal 让 SDK 能杀进程，Promise.race
  // 保证即使实现不理会 signal，也不会把启动卡死（失败照旧只记 WARN，不阻塞 spawn）。
  const timeoutMs = 8000;
  const controller = new AbortController();
  let abortTimer = null;
  const timeout = new Promise((_, reject) => {
    abortTimer = setTimeout(() => {
      controller.abort();
      reject(new Error("运行超过 " + timeoutMs + "ms，已中止"));
    }, timeoutMs);
  });
  try {
    // 以 root 身份直接跑（exec 默认按镜像里的默认用户降权，写 /etc 会 Permission denied）；
    // 不用 `sudo -n sh -c` 是为了少一次 sudo 启动（约几百 ms，会拖到 ?cmd= 的首屏时间）。
    const running = vm.exec("sh", ["-c", script], {
      user: "root",
      timeout: timeoutMs,
      signal: controller.signal,
    });
    // abort 后 SDK 侧的迟到拒绝要吞掉，否则会变成 unhandledrejection。
    running.catch(() => {});
    const result = await Promise.race([running, timeout]);
    if (!result || result.exitCode !== 0) {
      const stderr = result && result.stderr ? String(result.stderr).slice(0, 200) : "";
      // stderr 带步骤标签（hostname-file / sethostname / hosts-rewrite / locale / prompt），方便定位是哪里降级。
      console.warn("[sandbox] 配置提示符失败：exitCode=" + (result ? result.exitCode : "null") + " stderr=" + JSON.stringify(stderr));
      recordBootPhase("配置提示符", started, "warn");
      return false;
    }
    recordBootPhase("配置提示符", started);
    return true;
  } catch (err) {
    const reason = controller.signal.aborted
      ? "运行超过 " + timeoutMs + "ms，已中止（AbortController）"
      : errorSummary(err);
    console.warn("[sandbox] 配置提示符失败：" + reason);
    recordBootPhase("配置提示符", started, "warn");
    return false;
  } finally {
    if (abortTimer !== null) clearTimeout(abortTimer);
  }
}

async function boot() {
  const params = new URLSearchParams(location.search);

  const imageStart = performance.now();
  const picked = await resolveDistro(params.get("distro"));
  const distro = picked.info;
  recordBootPhase("探测镜像", imageStart);

  const requestedCpus = Math.max(1, Math.min(4, Number.parseInt(params.get("cpus") || "4", 10) || 4));
  // 无 COI 时 SDK 拿不到 worker/共享内存，只能单核：meta 必须反映实际生效值。
  const cpus = state.coi ? requestedCpus : 1;
  const netOn = params.get("net") !== "0";
  const imageName = String(distro.url).split("/").pop();

  metaInfo.cpus = cpus;
  metaInfo.image = imageName;
  renderMeta();

  if (picked.ok) {
    updateDistroUi(distro);
  } else {
    updateMissingDistroUi();
    showImageCard(distro, picked.tried, picked.explicit);
    return;
  }

  setStage("booting", "启动中");

  const termStart = performance.now();
  await initTerminal();
  recordBootPhase("初始化终端", termStart);
  setStage("booting", "启动中");

  let createKernel;
  let sdkIsMobile = null;
  const sdkStart = performance.now();
  try {
    const moduleUrl = new URL("assets/sandbox/dist/web.mjs", document.baseURI).href;
    ({ createKernel, isMobile: sdkIsMobile } = await import(moduleUrl));
  } catch (err) {
    showKernelError("无法加载 SDK：" + (err && err.message ? err.message : String(err)));
    return;
  }
  recordBootPhase("加载 SDK", sdkStart);

  // 桌面档 2048 / 移动端 512，与 SDK autoMemoryMiB 的移动端降档语义一致。
  const memoryMiB = sdkIsMobile && sdkIsMobile() ? 512 : 2048;
  metaInfo.memoryMiB = memoryMiB;
  renderMeta();
  sandbox.config = { memoryMiB, cpus, transport: null, image: imageName };

  let offline = !netOn;
  let netAvailable = false;
  if (netOn) {
    setStage("booting", "检查网络");
    const netStart = performance.now();
    netAvailable = await checkWisp(4000);
    // 探测失败不能记 OK：同屏状态已是离线，清单要跟着标黄。
    recordBootPhase("检查网络", netStart, netAvailable ? "ok" : "warn");
    if (!netAvailable) {
      offline = true;
      setStage("booting", "离线启动");
    } else {
      setStage("booting", "启动中");
    }
  }

  const options = {
    distro: distro.url,
    memoryMiB,
    worker: state.coi
  };
  if (state.coi) {
    options.cpus = cpus;
  }
  if (netAvailable) {
    options.net = {
      kind: "net",
      backend: { kind: "wisp", servers: "wss://wisp.unkernel.dev:6680/" }
    };
  }
  let vm = null;
  const started = performance.now();
  try {
    vm = await createKernel(options);
  } catch (err) {
    if (netAvailable) {
      const fallback = Object.assign({}, options);
      delete fallback.net;
      try {
        vm = await createKernel(fallback);
        offline = true;
      } catch (fallbackErr) {
        showKernelError(errorSummary(fallbackErr));
        return;
      }
    } else {
      showKernelError(errorSummary(err));
      return;
    }
  }

  kernel = vm;
  // 内核已真正启动：从这里开始，状态行与启动清单才有可信值。
  setRuntimeInfoVisible(true);
  // 同一个数值同时写 bootMs 与清单行，避免两次 performance.now() 带来的 1ms 漂移。
  state.bootMs = recordBootPhase("启动内核", started);
  state.transport = vm.transport || null;
  metaInfo.transport = state.transport || "unknown";
  renderMeta();
  if (sandbox.config) sandbox.config.transport = metaInfo.transport;
  syncState();

  // 主机名与提示符要在 bash 读 /etc/profile 之前就位，所以放在 spawn 之前；失败只记 WARN。
  await configureGuestIdentity(vm);
  // shellStart 放在身份配置之后：否则「配置提示符」与「启动 shell」把同一段时间算两遍。
  const shellStart = performance.now();
  try {
    shell = await vm.spawn(undefined, undefined, { cols: term.cols, rows: term.rows });
  } catch (err) {
    showKernelError("内核已启动，但打不开 shell：" + errorSummary(err));
    return;
  }
  recordBootPhase("启动 shell", shellStart);
  shellAlive = true;
  // 无条件按当前终端尺寸同步一次：pty 可能继承了更早的内核 console 尺寸（例如启动清单
  // 占位后网格变小），不能假定 spawn 的尺寸就是最终网格。之后再按变化去重。
  shellCols = 0;
  shellRows = 0;
  applyShellResize(term.cols, term.rows);
  shell.ended.then(handleShellEnd, handleShellEnd);

  // 输出流改成 reader.read() 循环 + MessageChannel 让出任务：wterm 的 write 是同步的，
  // 大输出（seq 20000 等）需要每 16ms / 256KiB 把主线程让回一次渲染。
  pumpShellOutput(new TextDecoder()).catch((err) => {
    setTimeout(() => {
      if (shellExitShown) return;
      if (shell && shell.exitCode !== null && shell.exitCode !== undefined) return;
      if (state.stage === "ready" || state.stage === "booting") {
        showKernelError("shell 输出中断：" + errorSummary(err));
      }
    }, 200);
  });

  term.onData(handleTermData);

  // 案例先跑，?cmd= 后跑；两者都结束后才把控制权交给学生。
  const caseId = params.get("case");
  let caseFailures = null;
  let caseDef = null;
  if (caseId) {
    caseDef = (window.SANDBOX_CASE_MAP || {})[caseId] || null;
    if (caseDef) {
      const caseStart = performance.now();
      caseFailures = await runCase(caseDef);
      recordBootPhase("执行场景预置", caseStart, caseFailures && caseFailures.length ? "fail" : "ok");
    }
  }

  const commands = params.getAll("cmd").filter((cmd) => cmd !== "");
  if (commands.length) {
    const cmdStart = performance.now();
    let echoRestored = false;
    let cmdStatus = "ok";
    if (shellAlive) await disableEcho();
    for (let i = 0; i < commands.length; i += 1) {
      const cmd = commands[i];
      if (!shellAlive) break;
      setStage("booting", "执行命令 " + (i + 1) + "/" + commands.length);
      const last = i === commands.length - 1;
      const result = await runVisibleCommand(cmd, STOP_TIMEOUT_MS, last);
      if (last && result.code !== "timeout" && result.code !== "exit") echoRestored = true;
      if (result.code === "timeout" || result.code === "exit") {
        // 超时 / shell 退出不能记成 OK：按实际结果标黄或标红。
        cmdStatus = result.code === "timeout" ? "warn" : "fail";
        break;
      }
    }
    if (shellAlive && !echoRestored) await restoreEcho();
    // 记录移出 shellAlive 判断：shell 已退出时同样要留下失败行，否则清单全 OK 与错误卡片矛盾。
    recordBootPhase("执行预置命令", cmdStart, shellAlive ? cmdStatus : "fail");
  }
  // 就绪前统一自检一次：覆盖 ?cmd= 超时、命令 exit、case setup 失败等所有退出路径。
  if (shellAlive) {
    const echoStart = performance.now();
    // 只有本次真的执行过 ?cmd=（会主动关回显再恢复）才静默；普通启动出现回显关闭
    // 属于真实异常，要照常提示。ensureEchoOn 的三态：true=正常（含 readline -icanon 编辑态）、
    // false=真故障且恢复失败、null=未知，只有后两者才记 warn。
    const echoOk = await ensureEchoOn("就绪前自检", true, commands.length > 0);
    recordBootPhase("回显自检", echoStart, echoOk === true ? "ok" : "warn");
  }

  if (shellAlive) {
    markReady(offline);
    if (caseId && !caseDef) {
      showUnknownCase(caseId);
    } else if (caseFailures && caseFailures.length) {
      showSetupFailure(caseFailures, caseDef);
    } else if (offline && netOn) {
      showNetCard();
    }
  }
  focusTerminal();
}

function errorSummary(err) {
  if (!err) return "未知错误";
  if (typeof err === "string") return err;
  if (err.stack) return String(err.stack);
  if (err.message) return String(err.message);
  try {
    return JSON.stringify(err);
  } catch (jsonErr) {
    return String(err);
  }
}

async function enableCrossOriginIsolation() {
  if (window.crossOriginIsolated === true) return false;
  if (!location.protocol.startsWith("http")) return false;
  if (!("serviceWorker" in navigator)) return false;
  if (sessionStorage.getItem("sandbox-coi-tried") === "1") return false;

  sessionStorage.setItem("sandbox-coi-tried", "1");
  setStage("booting", "启用共享内存");
  try {
    const scriptUrl = new URL("coi-serviceworker.min.js", document.baseURI).href;
    const pageScope = new URL("./", document.baseURI).pathname;
    const scopes = pageScope === "/" ? ["/"] : ["/", pageScope];
    let registration = null;
    let lastError = null;
    for (const scope of scopes) {
      try {
        registration = await navigator.serviceWorker.register(scriptUrl, { scope });
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (!registration) throw lastError || new Error("service worker 注册失败");
    await Promise.race([navigator.serviceWorker.ready, sleep(6000)]);
    registration.update().catch(() => {});
    location.reload();
    return true;
  } catch (err) {
    state.error = "coi-serviceworker 注册失败：" + errorSummary(err);
    syncState();
    return false;
  }
}

// ---------------------------------------------------------------------------
// ?diag=1 输入诊断模式：记录按键 / 组合输入 / term.onData / 写 shell 队列 / shell 回显，
// 供真实浏览器（Safari/Chrome + 中文输入法）复现打字问题时取证。
// 不加 diag 时：不建面板、不注册监听、不定义 window.__sandboxDiag。
// ---------------------------------------------------------------------------
const DIAG_ON = new URLSearchParams(location.search).get("diag") === "1";
const DIAG_MAX_ENTRIES = 1500;
// 面板只渲染尾部若干条，避免满量后每帧重排整段文本；完整 entries 仍供 log()/导出。
const DIAG_RENDER_TAIL = 200;

/** 控制字符转成可读形式（\r / \u0003），可打印字符（含中文）保持原样。 */
function diagEscape(text) {
  let out = "";
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    if (ch === "\\") out += "\\\\";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\t") out += "\\t";
    else if (code < 0x20 || code === 0x7f) out += "\\u" + code.toString(16).padStart(4, "0");
    else out += ch;
  }
  return out;
}

/** 只转义一次再加引号（不再套 JSON.stringify，日志里不会出现 \\u001b、\\r 这类二次转义）。 */
function diagQuote(text) {
  return "\"" + diagEscape(text).replace(/"/g, "\\\"") + "\"";
}

/** 剥掉 ANSI 转义序列（CSI / OSC / 其他 ESC 序列），累计字段只保留真实字符。 */
function diagStripAnsi(text) {
  return String(text)
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "")
    .replace(/\u001b\[[0-?]*[ -\/]*[@-~]/g, "")
    .replace(/\u001b[@-_]/g, "");
}

function diagSelectLog() {
  if (!diag || !diag.logEl) return;
  try {
    const range = document.createRange();
    range.selectNodeContents(diag.logEl);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  } catch (err) {
    /* 选中失败只影响手动复制体验，不影响日志 */
  }
}

async function copyDiagLog() {
  if (!diag) return;
  const text = diag.api.log();
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (err) {
    ok = false;
  }
  diag.api.lastCopy = ok
    ? "clipboard.writeText ok length=" + text.length
    : "clipboard.writeText 失败，已选中日志请手动复制";
  diag.api.lastCopyState = ok ? "ok" : "fail-manual-selection";
  if (!ok) diagSelectLog();
  if (diag.hintEl) {
    diag.hintEl.textContent = ok
      ? "已复制 " + text.length + " 个字符到剪贴板。"
      : "复制失败，请手动复制下方日志（已选中）。";
  }
}

function downloadDiagLog() {
  if (!diag) return;
  const text = diag.api.log();
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "sandbox-diag-" + Date.now() + ".txt";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (diag.hintEl) diag.hintEl.textContent = "已导出 " + text.length + " 个字符的 .txt 日志。";
}

function diagLogOnData(data) {
  if (!diag) return;
  diag.recentData = (diag.recentData + data).slice(-160);
  diag.append(diag.stamp() + " term.onData data=" + diagQuote(data)
    + " 累计=" + diagQuote(diagStripAnsi(diag.recentData)));
}

function diagLogWrite(text) {
  if (!diag) return;
  const value = String(text);
  diag.recentWrite = (diag.recentWrite + value).slice(-160);
  const bytes = Array.from(new TextEncoder().encode(value));
  diag.append(diag.stamp() + " shell 写入队列 bytes=[" + bytes.join(",") + "] text="
    + diagQuote(value) + " 累计=" + diagQuote(diagStripAnsi(diag.recentWrite)));
}

function diagLogEcho(text, mode) {
  if (!diag) return;
  const value = String(text);
  diag.recentEcho = (diag.recentEcho + value).slice(-160);
  // buffer 模式（案例准备阶段）这段文本并未写进终端，标签不能写成「回显」。
  const label = mode === "live" ? "shell 回显 echo（已写进终端）" : "shell 输出 output（buffer 模式，未写进终端）";
  diag.append(diag.stamp() + " " + label + " text=" + diagQuote(value)
    + " 累计=" + diagQuote(diagStripAnsi(diag.recentEcho)));
}

function initDiag() {
  if (diag) return;

  const root = document.createElement("details");
  root.id = "sandbox-diag";
  root.className = "sandbox-diag";
  root.open = true;

  const summary = document.createElement("summary");
  summary.className = "sandbox-diag-summary";
  summary.textContent = "输入诊断日志（diag=1）";

  const actions = document.createElement("div");
  actions.className = "sandbox-diag-actions";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "sandbox-diag-btn";
  copyBtn.textContent = "复制日志";

  const downloadBtn = document.createElement("button");
  downloadBtn.type = "button";
  downloadBtn.className = "sandbox-diag-btn";
  downloadBtn.textContent = "下载 .txt";

  const hintEl = document.createElement("p");
  hintEl.className = "sandbox-diag-hint";
  hintEl.textContent = "记录每一次按键、组合输入、term.onData、写入 shell 的字节与 shell 回显。";

  const logEl = document.createElement("pre");
  logEl.className = "sandbox-diag-log";

  actions.appendChild(copyBtn);
  actions.appendChild(downloadBtn);
  root.appendChild(summary);
  root.appendChild(actions);
  root.appendChild(hintEl);
  root.appendChild(logEl);

  const entries = [];
  const api = {
    lastCopy: null,
    lastCopyState: null,
    log() {
      return entries.join("\n");
    }
  };

  let renderScheduled = false;
  const render = () => {
    renderScheduled = false;
    logEl.textContent = entries.slice(-DIAG_RENDER_TAIL).join("\n");
    logEl.scrollTop = logEl.scrollHeight;
  };
  const append = (line) => {
    entries.push(line);
    if (entries.length > DIAG_MAX_ENTRIES) entries.splice(0, entries.length - DIAG_MAX_ENTRIES);
    if (!renderScheduled) {
      renderScheduled = true;
      requestAnimationFrame(render);
    }
  };
  const stamp = () => {
    const d = new Date();
    const pad = (n, width) => String(n).padStart(width || 2, "0");
    return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) + "." + pad(d.getMilliseconds(), 3);
  };

  diag = {
    entries,
    logEl,
    hintEl,
    api,
    append,
    stamp,
    recentData: "",
    recentWrite: "",
    recentEcho: ""
  };
  window.__sandboxDiag = api;

  // 捕获阶段监听 #terminal：xterm 的 helper textarea 是它的子节点。
  for (const type of ["keydown", "keypress", "keyup"]) {
    TERMINAL_EL.addEventListener(type, (event) => {
      if (!diag) return;
      const caps = typeof event.getModifierState === "function" ? event.getModifierState("CapsLock") : false;
      diag.append(stamp() + " " + type
        + " key=" + JSON.stringify(diagEscape(event.key))
        + " code=" + JSON.stringify(diagEscape(event.code))
        + " keyCode=" + event.keyCode
        + " shiftKey=" + Boolean(event.shiftKey)
        + " capsLock=" + Boolean(caps)
        + " isComposing=" + Boolean(event.isComposing));
    }, true);
  }
  for (const type of ["compositionstart", "compositionupdate", "compositionend"]) {
    TERMINAL_EL.addEventListener(type, (event) => {
      if (!diag) return;
      const data = event.data === null || event.data === undefined ? "" : event.data;
      diag.append(stamp() + " " + type + " data=" + JSON.stringify(diagEscape(data)));
    }, true);
  }

  copyBtn.addEventListener("click", () => {
    copyDiagLog();
    focusTerminal();
  });
  downloadBtn.addEventListener("click", () => {
    downloadDiagLog();
    focusTerminal();
  });
  // 与 #sandbox-notice 一致：mousedown 不抢焦点（也不影响 details 的展开/折叠），
  // 动作结束后把焦点还给 xterm，否则用户继续打字会“完全没反应”。
  for (const el of [summary, copyBtn, downloadBtn]) {
    el.addEventListener("mousedown", (event) => event.preventDefault());
  }
  summary.addEventListener("click", () => {
    focusTerminal();
  });

  document.body.appendChild(root);
}

async function main() {
  if (DIAG_ON) initDiag();
  RESTART_BTN.addEventListener("click", reload);

  if (location.protocol === "file:") {
    showFileCard();
    return;
  }

  const reloading = await enableCrossOriginIsolation();
  if (reloading) return;

  state.coi = window.crossOriginIsolated === true;
  syncState();

  if (typeof WebAssembly !== "object" || typeof WebAssembly.Suspending !== "function" || typeof WebAssembly.promising !== "function") {
    showJspiCard();
    return;
  }

  try {
    await boot();
  } catch (err) {
    showKernelError(errorSummary(err));
  }
}

main();
})();
