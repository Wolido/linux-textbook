/*
 * 第 8 章：Web 与 API。
 * 新增案例请写在 window.SANDBOX_CASES_CH08 数组里，id 用 c8- 前缀。
 * setup 可以起 127.0.0.1 上的本地服务（不联网），但必须先清理旧进程/端口。
 * 失败要能看见：curl -fsS 等命令返回非 0 时，页面会指出第几步失败。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH08 = [
    {
      id: "c8-http",
      title: "第八章：perl 本地 HTTP 服务已启动，试 curl http://127.0.0.1:8080/",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/web/site",
        "cd sandbox-lab/web",
        writeFile("site/index.html", [
          "<!doctype html>",
          '<html lang="zh-CN">',
          "<head><meta charset=\"utf-8\"><title>本地实验页</title></head>",
          "<body><h1>Hello from perl</h1><p>这是沙箱里用 perl 起的本地 HTTP 服务。</p></body>",
          "</html>"
        ]),
        writeFile("site/data.json", [
          "[",
          '  {"name": "zhangsan", "score": 92},',
          '  {"name": "lisi", "score": 78}',
          "]"
        ]),
        writeFile("mini-httpd.pl", [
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
          "  while (my $line = <$c>) { last if $line =~ /^\\r?\\n$/; }",
          "  my ($method, $path) = split / /, ($req || \"\");",
          '  $path = "/index.html" if !defined $path || $path eq "/";',
          "  $path =~ s/\\?.*//;",
          "  $path =~ s/\\.\\.//g;",
          '  my $file = "$root$path";',
          "  if (-f $file) {",
          '    open my $fh, "<", $file or do { print $c "HTTP/1.1 500 Internal Server Error\\r\\nContent-Length: 0\\r\\nConnection: close\\r\\n\\r\\n"; close $c; next; };',
          "    binmode $fh;",
          "    local $/;",
          "    my $body = <$fh>;",
          "    close $fh;",
          '    print $c "HTTP/1.1 200 OK\\r\\nContent-Type: text/html; charset=utf-8\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
          "  } else {",
          '    my $body = "404 Not Found\\n";',
          '    print $c "HTTP/1.1 404 Not Found\\r\\nContent-Type: text/plain\\r\\nContent-Length: ".length($body)."\\r\\nConnection: close\\r\\n\\r\\n$body";',
          "  }",
          "  close $c;",
          "}"
        ]),
        "chmod 755 mini-httpd.pl",
        "if [ -f server.pid ]; then kill \"$(cat server.pid)\" 2>/dev/null || true; rm -f server.pid; fi",
        "pkill -f 'mini-httpd.pl site 8080' 2>/dev/null || true",
        "rm -f server.log",
        "perl mini-httpd.pl site 8080 > server.log 2>&1 & echo $! > server.pid",
        "sleep 1",
        "curl -fsS http://127.0.0.1:8080/ >/dev/null",
        "ls -l mini-httpd.pl site/ server.pid"
      ]
    }
  ];
})();
