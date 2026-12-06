#!/usr/bin/env python3
"""本地服务器：为浏览器里的 unkernel 沙箱提供 Range 请求与 COOP/COEP 头。

只用 Python 标准库。用法：
    python3 tools/serve.py [端口] [--open] [--open-page=index.html] [--distro=alpine]

`--open-page` 指定打开/打印哪个页面（相对路径，缺省 sandbox.html）。
根目录固定为仓库根（本文件所在目录的上一级）。默认端口 8766，被占用时
自动向后找空闲端口。绑定 127.0.0.1，不对外网开放。
"""

import http.server
import os
import re
import socket
import sys
import urllib.parse
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_PORT = 8766

TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".wasm": "application/wasm",
    ".erofs": "application/octet-stream",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
}


class SandboxHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        # 服务根始终是仓库根，与启动进程的 cwd 无关。
        super().__init__(*args, directory=ROOT, **kwargs)

    # 每个响应都带同源隔离头；206 也走 end_headers，因此不会漏。
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
        # 允许根目录的 coi-serviceworker 以 / 为 scope 注册。
        self.send_header("Service-Worker-Allowed", "/")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def guess_type(self, path):
        ext = os.path.splitext(path)[1].lower()
        return TYPES.get(ext, super().guess_type(path))

    def list_directory(self, path):
        # 不提供目录列表，避免把仓库当成文件浏览器。
        self.send_error(403, "Forbidden", "不提供目录列表")
        return None

    def do_HEAD(self):
        self._serve(head=True)

    def do_GET(self):
        self._serve(head=False)

    def _serve(self, head):
        # 拒绝 .git、.idea、.DS_Store 等隐藏路径；正常资源路径不受影响。
        raw_path = urllib.parse.urlsplit(self.path).path
        decoded = urllib.parse.unquote(raw_path)
        if any(part.startswith(".") for part in decoded.split("/") if part):
            self.send_error(404, "Not Found", "路径不存在")
            return

        path = self.translate_path(self.path)

        if os.path.isdir(path):
            if not urllib.parse.urlsplit(self.path).path.endswith("/"):
                self.send_response(301)
                self.send_header("Location", self.path + "/")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_error(403, "Forbidden", "不提供目录列表")
            return

        if not os.path.isfile(path):
            self.send_error(404, "Not Found", "文件不存在")
            return

        size = os.path.getsize(path)
        content_type = self.guess_type(path)
        start, end = 0, size - 1
        status = 200

        range_header = self.headers.get("Range")
        if range_header:
            match = re.match(r"bytes=(\d*)-(\d*)$", range_header.strip())
            if match and (match.group(1) or match.group(2)):
                if match.group(1):
                    start = int(match.group(1))
                    end = int(match.group(2)) if match.group(2) else size - 1
                else:
                    suffix = int(match.group(2))
                    start = max(0, size - suffix)
                    end = size - 1
                end = min(end, size - 1)
                if start > end or start >= size:
                    self.send_response(416)
                    self.send_header("Content-Range", "bytes */%d" % size)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                status = 206

        length = max(0, end - start + 1)
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        if status == 206:
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        self.end_headers()

        if head:
            return
        with open(path, "rb") as handle:
            handle.seek(start)
            remaining = length
            while remaining > 0:
                chunk = handle.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    return
                remaining -= len(chunk)

    def log_message(self, fmt, *args):
        if os.environ.get("VERBOSE"):
            sys.stderr.write(fmt % args + "\n")


def pick_port(preferred):
    for port in range(preferred, preferred + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
        return port
    raise SystemExit("找不到空闲端口，请稍后重试。")


def main():
    args = sys.argv[1:]
    open_browser = "--open" in args
    distro = None
    port = DEFAULT_PORT
    page = "sandbox.html"

    for arg in args:
        if arg.startswith("--distro="):
            distro = arg.split("=", 1)[1]
        elif arg.startswith("--open-page="):
            page = arg.split("=", 1)[1].strip().lstrip("/")
        elif arg.isdigit():
            port = int(arg)

    if not page:
        page = "sandbox.html"

    port = pick_port(port)
    url = "http://127.0.0.1:%d/%s" % (port, page)
    if distro:
        url += "?distro=" + urllib.parse.quote(distro)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), SandboxHandler)
    server.daemon_threads = True

    print("教材根目录：%s" % ROOT)
    print("沙箱地址：%s" % url)
    print("按 Ctrl+C 停止服务器。")

    if open_browser:
        try:
            webbrowser.open(url)
        except Exception as exc:  # 无图形界面时不阻塞服务器
            print("自动打开浏览器失败：%s" % exc)
            print("请手动打开上面的地址。")

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务器已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
