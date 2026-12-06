#!/usr/bin/env perl
# 本地服务器：为浏览器里的 unkernel 沙箱提供 Range 请求与 COOP/COEP 头。
#
# 只用 Perl 5 核心模块。用法：
#   perl tools/serve.pl [端口] [--open] [--open-page=index.html] [--distro=alpine]
#
# `--open-page` 指定打开/打印哪个页面（相对路径，缺省 sandbox.html）。
# 根目录固定为仓库根（本文件所在目录的上一级）。默认端口 8766，被占用时
# 在 8766–8785 之间顺延。绑定 127.0.0.1，不对外网开放。
#
# 关键实现：
#   1. 并发：父进程 accept，之后 fork 子进程处理该连接；子进程先关闭监听
#      socket，避免端口占用，处理完 exit 0。SIGCHLD=IGNORE 自动回收僵尸。
#   2. Range：用 sysopen/sysseek/sysread 从 64 KB 分块流式发送，绝不把
#      .erofs 整个读进内存。
#   3. 路径校验：先解码 %XX，再拒绝 "."/".." 起点和以 "." 开头的隐藏段，
#      与 serve.py 保持一致。

use strict;
use warnings;

use IO::Socket::INET;
use Fcntl qw(O_RDONLY SEEK_SET);
use File::Spec;
use File::Basename qw(dirname);
use Cwd qw(abs_path);

$| = 1;

my $SCRIPT = abs_path(__FILE__);
my $ROOT = abs_path(dirname($SCRIPT) . '/..');
my $DEFAULT_PORT = 8766;
my %TYPES = (
    '.html' => 'text/html; charset=utf-8',
    '.htm'  => 'text/html; charset=utf-8',
    '.js'   => 'text/javascript; charset=utf-8',
    '.mjs'  => 'text/javascript; charset=utf-8',
    '.css'  => 'text/css; charset=utf-8',
    '.wasm' => 'application/wasm',
    '.erofs'=> 'application/octet-stream',
    '.json' => 'application/json; charset=utf-8',
    '.svg'  => 'image/svg+xml',
    '.png'  => 'image/png',
    '.jpg'  => 'image/jpeg',
    '.jpeg' => 'image/jpeg',
    '.gif'  => 'image/gif',
    '.webp' => 'image/webp',
    '.ico'  => 'image/x-icon',
    '.woff' => 'font/woff',
    '.woff2'=> 'font/woff2',
    '.txt'  => 'text/plain; charset=utf-8',
    '.md'   => 'text/markdown; charset=utf-8',
);

sub url_decode {
    my ($value) = @_;
    $value =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge;
    return $value;
}

sub guess_type {
    my ($path) = @_;
    my $ext = '';
    if ($path =~ /(\.[^.\/]+)$/) {
        $ext = lc($1);
    }
    return $TYPES{$ext} // 'application/octet-stream';
}

sub pick_port {
    my ($preferred) = @_;
    for my $port ($preferred .. $preferred + 19) {
        my $listener = IO::Socket::INET->new(
            LocalAddr => '127.0.0.1',
            LocalPort => $port,
            Proto     => 'tcp',
            Listen    => 128,
            ReuseAddr => 1,
        );
        return ($port, $listener) if $listener;
    }
    die "找不到空闲端口（已尝试 $preferred–" . ($preferred + 19) . "），请稍后重试。\n";
}

sub send_common_headers {
    my ($client) = @_;
    print $client "Cross-Origin-Opener-Policy: same-origin\r\n";
    print $client "Cross-Origin-Embedder-Policy: require-corp\r\n";
    print $client "Cross-Origin-Resource-Policy: cross-origin\r\n";
    print $client "Service-Worker-Allowed: /\r\n";
    print $client "Accept-Ranges: bytes\r\n";
    print $client "Cache-Control: no-store\r\n";
    print $client "Connection: close\r\n";
}

sub send_error_response {
    my ($client, $status, $reason, $message, $head) = @_;
    my $body = "$message\n";
    my $length = length($body);
    print $client "HTTP/1.1 $status $reason\r\n";
    send_common_headers($client);
    print $client "Content-Type: text/plain; charset=utf-8\r\n";
    print $client "Content-Length: $length\r\n";
    if ($status == 405) {
        print $client "Allow: GET, HEAD\r\n";
    }
    print $client "\r\n";
    print $client $body unless $head;
}

sub handle_client {
    my ($client) = @_;
    $client->autoflush(1);
    binmode($client);

    my $request_line = <$client>;
    return unless defined $request_line;
    $request_line =~ s/\r?\n$//;
    my ($method, $target) = split(/\s+/, $request_line, 3);
    return unless defined $method && defined $target;

    my %headers;
    my $header_count = 0;
    while (my $line = <$client>) {
        last if $line =~ /^\r?\n$/;
        $line =~ s/\r?\n$//;
        my ($key, $value) = split(/:\s*/, $line, 2);
        next unless defined $key && defined $value;
        $headers{lc($key)} = $value;
        last if ++$header_count > 200;
    }

    my $head = $method eq 'HEAD';
    if ($method ne 'GET' && $method ne 'HEAD') {
        send_error_response($client, 405, 'Method Not Allowed', '不支持的请求方法', $head);
        return;
    }

    my $path = $target;
    $path =~ s/[?#].*$//;
    if ($path =~ m{^[A-Za-z][A-Za-z0-9+.-]*://[^/]*(/.*)?$}) {
        $path = defined $1 ? $1 : '/';
    }

    my $decoded = url_decode($path);
    if (index($decoded, "\0") >= 0) {
        send_error_response($client, 404, 'Not Found', '路径不存在', $head);
        return;
    }

    # 路径校验：拒绝 "." / ".." 段、隐藏段（.git/.idea/.DS_Store）和反斜杠段。
    my @parts = grep { $_ ne '' } split('/', $decoded);
    for my $part (@parts) {
        if ($part eq '.' || $part eq '..' || $part =~ /^\./ || $part =~ /\\/) {
            send_error_response($client, 404, 'Not Found', '路径不存在', $head);
            return;
        }
    }

    my $fs_path = @parts ? File::Spec->catfile($ROOT, @parts) : $ROOT;
    if (-d $fs_path) {
        send_error_response($client, 403, 'Forbidden', '不提供目录列表', $head);
        return;
    }
    if (!-f $fs_path) {
        send_error_response($client, 404, 'Not Found', '文件不存在', $head);
        return;
    }

    my $size = -s $fs_path;
    $size = 0 unless defined $size;
    my $content_type = guess_type($fs_path);

    my ($start, $end, $status) = (0, $size - 1, 200);
    my $range = $headers{'range'};
    if (defined $range && $range =~ /^\s*bytes=(\d*)-(\d*)\s*$/i) {
        my ($first, $last) = ($1, $2);
        if ($first ne '' || $last ne '') {
            if ($first eq '') {
                my $suffix = $last + 0;
                $start = $size - $suffix;
                $start = 0 if $start < 0;
                $end = $size - 1;
            } else {
                $start = $first + 0;
                $end = $last ne '' ? $last + 0 : $size - 1;
            }
            $end = $size - 1 if $end > $size - 1;

            if ($start > $end || $start >= $size) {
                print $client "HTTP/1.1 416 Range Not Satisfiable\r\n";
                send_common_headers($client);
                print $client "Content-Type: text/plain; charset=utf-8\r\n";
                print $client "Content-Range: bytes */$size\r\n";
                print $client "Content-Length: 0\r\n\r\n";
                return;
            }
            $status = 206;
        }
    }

    my $length = $end - $start + 1;
    $length = 0 if $length < 0;

    my $fh;
    if (!$head && $length > 0) {
        if (!sysopen($fh, $fs_path, O_RDONLY)) {
            send_error_response($client, 500, 'Internal Server Error', '无法打开文件', $head);
            return;
        }
        binmode($fh);
        if ($start > 0) {
            if (!defined sysseek($fh, $start, SEEK_SET)) {
                close $fh;
                send_error_response($client, 500, 'Internal Server Error', '无法定位文件', $head);
                return;
            }
        }
    }

    my $reason = $status == 206 ? 'Partial Content' : 'OK';
    print $client "HTTP/1.1 $status $reason\r\n";
    send_common_headers($client);
    print $client "Content-Type: $content_type\r\n";
    print $client "Content-Length: $length\r\n";
    print $client "Content-Range: bytes $start-$end/$size\r\n" if $status == 206;
    print $client "\r\n";

    if ($head) {
        return;
    }

    # Range 流式发送：每次最多读 64 KB，写失败就静默结束，服务器继续 accept。
    my $remaining = $length;
    while ($remaining > 0) {
        my $want = $remaining > 65536 ? 65536 : $remaining;
        my $read = sysread($fh, my $buffer, $want);
        last if !defined $read || $read <= 0;
        my $offset = 0;
        while ($offset < $read) {
            my $written = syswrite($client, $buffer, $read - $offset, $offset);
            if (!defined $written || $written <= 0) {
                close $fh;
                return;
            }
            $offset += $written;
        }
        $remaining -= $read;
    }
    close $fh if defined $fh;
}

my $preferred = $DEFAULT_PORT;
my $open_browser = 0;
my $distro;
my $page = 'sandbox.html';
for my $arg (@ARGV) {
    if ($arg eq '--open') {
        $open_browser = 1;
    } elsif ($arg =~ /^--distro=(.*)$/s) {
        $distro = $1;
    } elsif ($arg =~ /^--open-page=(.*)$/s) {
        $page = $1;
        $page =~ s{^/+}{};
        $page =~ s/^\s+|\s+$//g;
    } elsif ($arg =~ /^\d+$/) {
        $preferred = $arg + 0;
    }
}
$page = 'sandbox.html' if $page eq '';

my ($port, $listener) = pick_port($preferred);
my $url = "http://127.0.0.1:$port/$page";
if (defined $distro && $distro ne '') {
    my $query = $distro;
    $query =~ s/([^A-Za-z0-9_.~-])/sprintf('%%%02X', ord($1))/ge;
    $url .= "?distro=$query";
}

print "教材根目录：$ROOT\n";
if ($port != $preferred) {
    print "端口 $preferred 被占用，改用 $port。\n";
}
print "沙箱地址：$url\n";
print "并发模型：每个连接 fork 一个子进程（父进程继续 accept）\n";
print "按 Ctrl+C 停止服务器。\n";

if ($open_browser) {
    my @openers = $^O eq 'darwin' ? ('open') : ('xdg-open', 'open');
    my $opened = 0;
    for my $opener (@openers) {
        my $rc = system($opener, $url);
        if ($rc == 0) {
            $opened = 1;
            last;
        }
    }
    if (!$opened) {
        print "自动打开浏览器失败，请手动打开上面的地址。\n";
    }
}

$SIG{PIPE} = 'IGNORE';
$SIG{CHLD} = 'IGNORE';
$listener->autoflush(1);

while (my $client = $listener->accept()) {
    my $pid = fork();
    if (!defined $pid) {
        warn "fork 失败：$!\n";
        close $client;
        next;
    }
    if ($pid == 0) {
        close $listener;
        eval { handle_client($client); };
        close $client;
        exit 0;
    }
    close $client;
}
