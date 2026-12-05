/*
 * 沙箱案例装载器与工具函数。
 *
 * 目录与命名
 *   - 每个章一个文件：assets/sandbox/cases-chNN.js（NN = 02…11）。
 *   - 章文件只定义自己的数组：window.SANDBOX_CASES_CHNN = [ { id, title, setup }, ... ]。
 *   - sandbox.js 会在所有章文件之后按 ch02…ch11 顺序合并成对外的
 *     window.SANDBOX_CASES 与 window.SANDBOX_CASE_MAP，页面只认这两个契约。
 *
 * 怎么写一个新案例
 *   1. 打开对应章文件（例如第 3 章就是 cases-ch03.js）。
 *   2. 在数组里加一个对象：
 *        {
 *          id: "c3-umask",                 // 命名习惯：c<章号>-<短名>，全小写，尽量短
 *          title: "第三章：umask 与默认权限",  // 会显示在失败提示里，写清楚这一节在做什么
 *          setup: [                         // 每条命令都会被当作一行 shell 执行
 *            'cd "$HOME"',
 *            "mkdir -p sandbox-lab/umask",
 *            "cd sandbox-lab/umask",
 *            window.SANDBOX_HELPERS.writeFile("demo.txt", ["hello"]),
 *            "umask 022",
 *            "touch fresh.txt",
 *            "ls -l"
 *          ]
 *        }
 *   3. 如果章文件不存在，页面会跳过它；语法错误也只影响这一章，不会拖垮其它章。
 *
 * 约束（SPEC §3）
 *   - setup 必须幂等：刷新、重复打开同一个 case 都能得到同样的初始文件。
 *   - 不联网：不要 apt-get / curl 外网；本地 HTTP 演示可以起 127.0.0.1 服务。
 *   - 秒级完成：超过约 20 秒会被判为超时，页面会指出哪一步失败。
 *   - 失败要能看见：不要用 `|| true` 吞掉错误；非 0 退出码由页面显示第几步失败。
 *
 * 可用工具函数（window.SANDBOX_HELPERS）
 *   - quote(text)         把一段文本安全地包成 shell 单引号参数。
 *   - writeFile(path, lines)  生成一条 printf 命令，把 lines 逐行写进 path；
 *                             适合在 setup 里生成日志、CSV、源码、perl 脚本等素材。
 */
(function () {
  "use strict";

  function quote(line) {
    return "'" + String(line).replace(/'/g, "'\\''") + "'";
  }

  function writeFile(path, lines) {
    return "printf '%s\\n' " + lines.map(quote).join(" ") + " > " + path;
  }

  window.SANDBOX_HELPERS = {
    quote: quote,
    writeFile: writeFile
  };
})();
