#!/usr/bin/env python3
"""Zero-dependency local launcher for the CrossRefSECP showcase silo.

Starts a local HTTP server from this directory (avoiding browser file:// CORS
blocks on Markdown fetch) and opens the showcase in your default browser.
If port 8008 is already serving CrossRefSECP, it simply opens the existing URL.
"""

from __future__ import annotations

import functools
import http.server
import os
import socket
import sys
import threading
import urllib.request
import webbrowser

DEFAULT_PORT = 8008
HOST = "127.0.0.1"


def is_crossref_already_running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://{HOST}:{port}/index.html", timeout=0.6) as resp:
            body = resp.read(2048).decode("utf-8", errors="ignore")
            return "CROSSREFSECP" in body.upper()
    except Exception:
        return False


def find_free_port(start_port: int = DEFAULT_PORT, max_tries: int = 20) -> int:
    for port in range(start_port, start_port + max_tries):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((HOST, port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"No free port found in range {start_port}-{start_port + max_tries - 1}")


def main() -> int:
    root_dir = os.path.dirname(os.path.abspath(__file__))

    if is_crossref_already_running(DEFAULT_PORT):
        url = f"http://localhost:{DEFAULT_PORT}/"
        print(f"CrossRefSECP is already running at {url} — opening browser...")
        webbrowser.open(url)
        return 0

    port = find_free_port(DEFAULT_PORT)
    url = f"http://localhost:{port}/"

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root_dir)
    httpd = http.server.ThreadingHTTPServer((HOST, port), handler)

    print("=" * 64)
    print(f" CrossRefSECP Showcase running at: {url}")
    print(f" Root directory: {root_dir}")
    print(" Press Ctrl+C in this window to stop the server.")
    print("=" * 64)

    threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down CrossRefSECP server.")
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
