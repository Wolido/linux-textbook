/*
 * 第 8 章：Web 与 API。
 * 新增案例请写在 window.SANDBOX_CASES_CH08 数组里，id 用 c8- 前缀。
 * setup 可以起 127.0.0.1 上的本地服务（不联网），但必须先清理旧进程/端口。
 * 失败要能看见：curl -fsS 等命令返回非 0 时，页面会指出第几步失败。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  // 本地 perl 服务：静态文件 + /missing 之类走 404 + /echo 回显 POST 请求体。
  function httpdSource() {
    return [
      "#!/usr/bin/perl",
      "use strict;",
      "use warnings;",
      "$| = 1;",
      "use IO::Socket::INET;",
      'my $root = shift || ".";',
      "my $port = shift || 8080;",
      'my $srv = IO::Socket::INET->new(LocalAddr => "127.0.0.1", LocalPort => $port, Listen => 8, Reuse => 1) or die "无法监听端口 $port: $!";',
      'print "本地服务已启动: http://127.0.0.1:$port/ (root=$root)\\n";',
      "while (my $c = $srv->accept) {",
      "  my $req = <$c>;",
      "  my %hdr;",
      "  while (my $line = <$c>) {",
      '    last if $line =~ /^\\r?\\n$/;',
      '    if ($line =~ /^([^:]+):\\s*(.*?)\\r?\\n$/) { $hdr{lc $1} = $2; }',
      "  }",
      '  my ($method, $path) = split / /, ($req || "");',
      '  $path = "/" unless defined $path;',
      "  $path =~ s/\\?.*//;",
      '  $path = "/index.html" if $path eq "/";',
      '  my $body_in = "";',
      '  if (defined $hdr{"content-length"} && $hdr{"content-length"} =~ /^\\d+$/ && $hdr{"content-length"} > 0) {',
      '    read($c, $body_in, $hdr{"content-length"});',
      "  }",
      '  if ($path eq "/echo") {',
      '    my $body_out = "$body_in\\n";',
      '    print $c "HTTP/1.1 200 OK\\r\\nContent-Type: text/plain; charset=utf-8\\r\\nContent-Length: ".length($body_out)."\\r\\nConnection: close\\r\\n\\r\\n$body_out";',
      "    close $c;",
      "    next;",
      "  }",
      "  $path =~ s/\\.\\.//g;",
      '  my $file = "$root$path";',
      "  if (-f $file) {",
      '    open my $fh, "<", $file or do { print $c "HTTP/1.1 500 Internal Server Error\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n"; close $c; next; };',
      "    binmode $fh;",
      "    local $/;",
      "    my $body = <$fh>;",
      "    close $fh;",
      '    my $ctype = ($file =~ /\\.json$/) ? "application/json; charset=utf-8" : "text/html; charset=utf-8";',
      '    print $c "HTTP/1.1 200 OK\\r\\nContent-Type: $ctype\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
      "  } else {",
      '    my $body = "404 Not Found: $path\\n";',
      '    print $c "HTTP/1.1 404 Not Found\\r\\nContent-Type: text/plain; charset=utf-8\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
      "  }",
      "  close $c;",
      "}"
    ];
  }

  // 起服务前的清理 + 启动 + 有界就绪轮询 + 一次不带 || true 的自检，两个 case 共用。
  // 轮询上限 40 × 0.25s = 10s，留在页面 20s 的单步超时以内；真起不来时由最后一行自检报错。
  function serveLocal() {
    return [
      'cd "$HOME/sandbox-lab/web"',
      'if [ -f server.pid ]; then kill "$(cat server.pid)" 2>/dev/null || true; rm -f server.pid; fi',
      "pkill -f 'mini-httpd.pl site 8080' 2>/dev/null || true",
      "rm -f server.log",
      "perl mini-httpd.pl site 8080 > server.log 2>&1 & echo $! > server.pid",
      'i=0; until curl -fsS http://127.0.0.1:8080/ >/dev/null 2>&1; do i=$((i+1)); [ "$i" -ge 40 ] && break; sleep 0.25; done',
      "curl -fsS http://127.0.0.1:8080/ >/dev/null"
    ];
  }

  function siteFiles() {
    return [
      writeFile("site/index.html", [
        "<!doctype html>",
        '<html lang="zh-CN">',
        '<head><meta charset="utf-8"><title>本地实验页</title></head>',
        "<body><h1>Hello from perl</h1><p>这是沙箱里用 perl 起的本地 HTTP 服务。</p></body>",
        "</html>"
      ]),
      writeFile("site/data.json", [
        "[",
        '  {"name": "zhangsan", "score": 92},',
        '  {"name": "lisi", "score": 78}',
        "]"
      ])
    ];
  }

  window.SANDBOX_CASES_CH08 = [
    {
      id: "c8-http",
      title: "第八章：perl 本地 HTTP 服务已启动，试 curl -i http://127.0.0.1:8080/",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/web/site",
        "cd sandbox-lab/web"
      ].concat(siteFiles(), [
        writeFile("mini-httpd.pl", httpdSource()),
        "chmod 755 mini-httpd.pl"
      ], serveLocal(), [
        "curl -fsS http://127.0.0.1:8080/data.json >/dev/null",
        "ls -l mini-httpd.pl site/ server.pid"
      ])
    },
    {
      id: "c8-status",
      title: "第八章：同一个本地服务，看 404 与 /echo（curl -w '%{http_code}'）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/web/site",
        "cd sandbox-lab/web"
      ].concat(siteFiles(), [
        writeFile("mini-httpd.pl", httpdSource()),
        "chmod 755 mini-httpd.pl"
      ], serveLocal(), [
        '[ "$(curl -s -o /dev/null -w \'%{http_code}\' http://127.0.0.1:8080/missing)" = "404" ]',
        "curl -fsS -d 'material=LiFePO4' http://127.0.0.1:8080/echo",
        "ls -l mini-httpd.pl site/ server.pid"
      ])
    },
    {
      id: "c8-methods",
      title: "第八章：看请求方法、请求头与请求体（curl -v / -X POST / /echo）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/web/site",
        "cd sandbox-lab/web"
      ].concat(siteFiles(), [
        writeFile("methods-notes.txt", [
          "请求方法 / 请求头 / 请求体 观察单",
          "本地服务已由入口起好：只监听 127.0.0.1:8080，不联网。",
          "页面在 site/index.html，JSON 数据在 site/data.json，服务不解析 JSON、只把请求体原样回显。",
          "",
          "下面的命令都可以直接粘贴；每敲一条，先停手看屏幕，再把读数抄到横线处。",
          "",
          "1) 先看 GET 发出去的请求行和请求头",
          "   curl -v http://127.0.0.1:8080/data.json",
          "   盯住 > 开头的行：请求行 > GET /data.json HTTP/1.1，",
          "   以及请求头里的 Host: 127.0.0.1:8080、User-Agent、Accept: */*。",
          "   （> 是你发出的请求，< 是服务器回来的响应，别混在一起。）",
          "   读数：请求行 = ____________________    Host = ____________________",
          "",
          "2) 只取 POST 的正文（/echo 把请求体原样回显）",
          "   curl -s -X POST -d 'material=LiFePO4' http://127.0.0.1:8080/echo",
          "   屏幕上出现的 material=LiFePO4，就是你放进请求体的内容。",
          "",
          "3) 给 POST 加上响应头，对照着看响应",
          "   curl -i -X POST -d 'material=LiFePO4' http://127.0.0.1:8080/echo",
          "   -i 会把状态行和响应头一起打出来，最后一行仍是回显的请求体。",
          "",
          "4) 用 -v 看 POST 请求本身：方法、请求头、请求体",
          "   curl -v -X POST -d 'material=LiFePO4' http://127.0.0.1:8080/echo",
          "   请求行：> POST /echo HTTP/1.1",
          "   请求头：> Content-Type: application/x-www-form-urlencoded",
          "           > Content-Length: 16",
          "   请求体：material=LiFePO4（-d 默认按表单格式发送，16 是字节数）",
          "   读数：方法 = ______    Content-Type = ____________________    Content-Length = ______",
          "",
          "5) 换一种请求体格式：用 -H 把 Content-Type 改成 JSON",
          "   curl -v -X POST -H 'Content-Type: application/json' -d '{\"material\":\"LiFePO4\",\"batch\":7}' http://127.0.0.1:8080/echo",
          "   请求头里 Content-Type 变成 application/json，Content-Length 跟着新请求体变长；",
          "   回显的仍是原样正文。注意这个 perl 服务不解析 JSON，只负责回显；",
          "   真实 API 才会读取 JSON 字段，再把处理结果写进响应体。",
          "",
          "收尾对照：",
          "  - 方法：GET 取数据、POST 交数据，请求行第一行的动词跟着变",
          "  - 请求头：-H 加的 Content-Type 会出现在 > 开头的请求头里",
          "  - 请求体：-d 带的内容原样进正文，长度记在 Content-Length"
        ]),
        writeFile("mini-httpd.pl", httpdSource()),
        "chmod 755 mini-httpd.pl"
      ], serveLocal(), [
        '[ "$(curl -s -X POST -d \'material=LiFePO4\' http://127.0.0.1:8080/echo)" = "material=LiFePO4" ]',
        "ls -l mini-httpd.pl site/ server.pid methods-notes.txt"
      ])
    }
  ];
  // 教学用极简 stdio MCP server 与单行请求文件（按块写，避免单行超 tty 4096 字节上限）

  window.SANDBOX_CASES_CH08.push(
    {
      id: "c8-mcp",
      title: "第八章：本地 MCP stdio server 已就位（cat list.json 开始）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/mcp",
        "cd sandbox-lab/mcp"
      ].concat([
        "printf '%s\\n' '#!/usr/bin/env python3' '\"\"\"极简教学 MCP server：只使用 Python 3 标准库，经 stdio 收发一行一条的 JSON-RPC。' '' '按 2026-07-28 无状态版实现，只处理 client -> server 请求，' '支持 server/discover、tools/list、tools/call 三个方法。' '\"\"\"' 'import json' 'import sys' '' 'PROTOCOL_VERSION = \"2026-07-28\"' '' 'MATERIALS = {' '    \"LiFePO4\": {' '        \"formula\": \"LiFePO4\",' '        \"name\": \"磷酸铁锂\",' '        \"structure\": \"橄榄石型\",' '        \"usage\": \"锂离子电池正极材料\",' '    },' '    \"Si\": {' '        \"formula\": \"Si\",' '        \"name\": \"硅\",' '        \"structure\": \"金刚石立方\",' '        \"usage\": \"半导体器件与太阳能电池\",' '    },' '    \"Fe2O3\": {' '        \"formula\": \"Fe2O3\",' '        \"name\": \"三氧化二铁（赤铁矿）\",' '        \"structure\": \"刚玉型\",' '        \"usage\": \"炼铁原料与红色颜料\",' '    },' '}' '' 'TOOL = {' '    \"name\": \"material_info\",' '    \"title\": \"查询材料基本性质\",' '    \"description\": \"按化学式查询一种材料的基本性质，支持 LiFePO4、Si、Fe2O3。\",' '    \"inputSchema\": {' '        \"type\": \"object\",' '        \"properties\": {' '            \"formula\": {\"type\": \"string\", \"description\": \"材料化学式，例如 LiFePO4\"}' '        },' > mini_mcp.py",
        "printf '%s\\n' '        \"required\": [\"formula\"],' '    },' '}' '' '' 'def reply(obj):' '    # stdout 只放协议消息：一行紧凑 JSON + 换行 + flush' '    sys.stdout.write(json.dumps(obj, ensure_ascii=False, separators=(\",\", \":\")) + \"\\n\")' '    sys.stdout.flush()' '' '' 'def log(msg):' '    # 日志一律走 stderr，绝不污染 stdout' '    sys.stderr.write(\"[mini-mcp] \" + msg + \"\\n\")' '    sys.stderr.flush()' '' '' 'def handle(req):' '    if not isinstance(req, dict) or req.get(\"jsonrpc\") != \"2.0\":' '        return {\"jsonrpc\": \"2.0\", \"id\": None, \"error\": {\"code\": -32600, \"message\": \"Invalid Request\"}}' '    rid = req.get(\"id\")' '    if isinstance(rid, bool) or not (isinstance(rid, str) or isinstance(rid, (int, float))):' '        return {\"jsonrpc\": \"2.0\", \"id\": None, \"error\": {\"code\": -32600, \"message\": \"Invalid Request\"}}' '' '    method = req.get(\"method\")' '    params = req.get(\"params\") or {}' '    if not isinstance(params, dict):' '        params = {}' '' '    if method == \"server/discover\":' '        result = {' '            \"resultType\": \"complete\",' '            \"supportedVersions\": [PROTOCOL_VERSION],' '            \"capabilities\": {\"tools\": {}},' '            \"_meta\": {\"io.modelcontextprotocol/serverInfo\": {\"name\": \"mini-material-mcp\", \"version\": \"0.1.0\"}},' '        }' >> mini_mcp.py",
        "printf '%s\\n' '    elif method == \"tools/list\":' '        result = {' '            \"resultType\": \"complete\",' '            \"tools\": [TOOL],' '            \"ttlMs\": 3600000,' '            \"cacheScope\": \"private\",' '        }' '    elif method == \"tools/call\":' '        if params.get(\"name\") != \"material_info\":' '            return {\"jsonrpc\": \"2.0\", \"id\": rid, \"error\": {\"code\": -32602, \"message\": \"Invalid params: unknown tool\"}}' '        args = params.get(\"arguments\")' '        formula = args.get(\"formula\") if isinstance(args, dict) else None' '        if not isinstance(formula, str) or not formula.strip():' '            return {\"jsonrpc\": \"2.0\", \"id\": rid, \"error\": {\"code\": -32602, \"message\": \"Invalid params: formula is required\"}}' '        info = MATERIALS.get(formula)' '        if info is None:' '            result = {' '                \"resultType\": \"complete\",' '                \"isError\": True,' '                \"content\": [{\"type\": \"text\", \"text\": \"未收录该材料，可以试试 LiFePO4 / Si / Fe2O3\"}],' '                \"structuredContent\": {\"found\": False, \"formula\": formula, \"available\": list(MATERIALS)},' '            }' '        else:' '            text = \"%s（%s）：%s，常见用途：%s\" % (' '                info[\"name\"], info[\"formula\"], info[\"structure\"], info[\"usage\"]' '            )' '            result = {' >> mini_mcp.py",
        "printf '%s\\n' '                \"resultType\": \"complete\",' '                \"content\": [{\"type\": \"text\", \"text\": text}],' '                \"structuredContent\": info,' '            }' '    else:' '        return {\"jsonrpc\": \"2.0\", \"id\": rid, \"error\": {\"code\": -32601, \"message\": \"Method not found\"}}' '' '    return {\"jsonrpc\": \"2.0\", \"id\": rid, \"result\": result}' '' '' 'def main():' '    for line in sys.stdin:' '        line = line.strip()' '        if not line:' '            continue' '        try:' '            req = json.loads(line)' '        except ValueError:' '            log(\"parse error -32700\")' '            reply({\"jsonrpc\": \"2.0\", \"id\": None, \"error\": {\"code\": -32700, \"message\": \"Parse error\"}})' '            continue' '        resp = handle(req)' '        method = req.get(\"method\", \"?\") if isinstance(req, dict) else \"?\"' '        if \"error\" in resp:' '            log(\"%s -> error %d\" % (method, resp[\"error\"][\"code\"]))' '        else:' '            log(\"handled \" + str(method))' '        reply(resp)' '' '' 'if __name__ == \"__main__\":' '    main()' >> mini_mcp.py",
      writeFile("discover.json", [
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"server/discover\",\"params\":{\"_meta\":{\"io.modelcontextprotocol/protocolVersion\":\"2026-07-28\",\"io.modelcontextprotocol/clientCapabilities\":{},\"io.modelcontextprotocol/clientInfo\":{\"name\":\"lesson-client\",\"version\":\"0.1.0\"}}}}"
      ]),
      writeFile("list.json", [
        "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\",\"params\":{\"_meta\":{\"io.modelcontextprotocol/protocolVersion\":\"2026-07-28\",\"io.modelcontextprotocol/clientCapabilities\":{},\"io.modelcontextprotocol/clientInfo\":{\"name\":\"lesson-client\",\"version\":\"0.1.0\"}}}}"
      ]),
      writeFile("call.json", [
        "{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"_meta\":{\"io.modelcontextprotocol/protocolVersion\":\"2026-07-28\",\"io.modelcontextprotocol/clientCapabilities\":{},\"io.modelcontextprotocol/clientInfo\":{\"name\":\"lesson-client\",\"version\":\"0.1.0\"}},\"name\":\"material_info\",\"arguments\":{\"formula\":\"LiFePO4\"}}}"
      ]),
      writeFile("bad-params.json", [
        "{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"_meta\":{\"io.modelcontextprotocol/protocolVersion\":\"2026-07-28\",\"io.modelcontextprotocol/clientCapabilities\":{},\"io.modelcontextprotocol/clientInfo\":{\"name\":\"lesson-client\",\"version\":\"0.1.0\"}},\"name\":\"material_info\",\"arguments\":{}}}"
      ]),
      writeFile("实验指引.txt", [
        "MCP 动手观察单（极简 stdio server）",
        "当前目录：~/sandbox-lab/mcp；所有命令都自己敲；本实验不联网。",
        "",
        "目录里的文件：",
        "  mini_mcp.py       纯 Python 3 标准库写的教学 MCP server（stdio，2026-07-28 无状态格式）",
        "  discover.json     一行 server/discover 请求（查询 server 支持的版本与能力）",
        "  list.json         一行 tools/list 请求（查询工具清单与 inputSchema）",
        "  call.json         一行 tools/call 请求（调用 material_info 查 LiFePO4）",
        "  bad-params.json   一行 tools/call 请求（故意缺 formula，看 -32602 参数错误）",
        "",
        "1) 先看请求长什么样，再直接喂给 server",
        "   cat list.json",
        "   python3 mini_mcp.py < list.json",
        "   屏幕上一行是 stdout 的协议响应，另一行 [mini-mcp] ... 是 stderr 的日志。",
        "   记住：stdout 只能放协议消息，调试日志必须走 stderr。",
        "",
        "2) 把 stderr 日志收进文件，确认 stdout 干净",
        "   python3 mini_mcp.py < list.json 2>server.log",
        "   cat server.log",
        "   这回屏幕上只剩一行协议 JSON；[mini-mcp] handled tools/list 跑到了 server.log 里。",
        "   想看 server 版本与能力：python3 mini_mcp.py < discover.json 2>/dev/null | python3 -m json.tool",
        "",
        "3) 用管道把 JSON 排好看，读结构化结果",
        "   python3 mini_mcp.py < call.json 2>/dev/null | python3 -m json.tool",
        "   看 result.content 里的中文说明，以及 result.structuredContent 里的",
        "   formula / name / structure / usage 四个规整字段。",
        "",
        "4) 区分「参数格式不对」与「工具执行了但没查到」",
        "   python3 mini_mcp.py < bad-params.json 2>/dev/null | python3 -m json.tool",
        "   这是协议层 error，code 为 -32602，id 与原请求一致（3）。",
        "   再看「没查到」：sed 's/LiFePO4/TiO2/' call.json > unknown.json",
        "                   python3 mini_mcp.py < unknown.json 2>/dev/null | python3 -m json.tool",
        "   它会正常走 result（带 isError: true 与提示语），不是 -32602。",
        "",
        "5) 关闭方式",
        "   server 的循环读完输入、遇到 EOF 就自然结束，不会挂在后台。"
      ])
      ], [
        "python3 mini_mcp.py < call.json 2>/dev/null | grep -q structuredContent",
        "ls -l mini_mcp.py discover.json list.json call.json bad-params.json 实验指引.txt"
      ])
    }
  );
})();
