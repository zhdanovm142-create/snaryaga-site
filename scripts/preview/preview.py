"""Run the extracted site locally with Python 3. No requests to form handlers."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from sys import argv
from threading import Timer
from urllib.parse import urlsplit
import webbrowser

BASE = Path(__file__).resolve().parent
BUILD = BASE / "site" if (BASE / "site").exists() else BASE.parents[1] / "out"


class LocalPreview(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if urlsplit(self.path).path == "/__qa/":
            data = (BASE / "QA.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header("Content-Security-Policy", "connect-src 'self'; form-action 'none'")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass


if __name__ == "__main__":
    if not (BUILD / "index.html").is_file():
        raise SystemExit("Extract the complete package first or build out/ in the repository.")
    handler = partial(LocalPreview, directory=str(BUILD))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        url = "http://127.0.0.1:" + str(server.server_port) + "/"
        if "--qa" in argv:
            url += "__qa/"
        print(url, flush=True)
        print("Close this window or press Ctrl+C to stop. Form delivery disabled.", flush=True)
        if "--no-browser" not in argv:
            Timer(0.4, webbrowser.open, args=(url,)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
