"""Development server for the frontend: like `python3 -m http.server`, but never cached.

Plain http.server lets the browser keep old copies of JS files, so after an edit
the page can run stale code. Cache-Control: no-store makes the browser fetch
every file fresh on each load.

Run from the frontend folder:  python3 serve.py
"""

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"  # localhost only: this is a development server
PORT = 5500


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(NoCacheHandler, directory=str(Path(__file__).parent))
    with ThreadingHTTPServer((HOST, PORT), handler) as server:
        print(f"Serving frontend at http://{HOST}:{PORT}/ (no cache)")
        server.serve_forever()
