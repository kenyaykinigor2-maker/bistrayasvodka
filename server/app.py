import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import webbrowser


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
DEMO_DATA = ROOT / "public" / "api" / "demo.json"


class DashboardHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        if urlsplit(self.path).path != "/api/demo.json":
            return super().send_head()

        try:
            payload = DEMO_DATA.open("rb")
        except OSError:
            self.send_error(503, "Demo data unavailable")
            return None
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(DEMO_DATA.stat().st_size))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        return payload

    def list_directory(self, path):
        self.send_error(404)
        return None


def main():
    parser = argparse.ArgumentParser(description="Local demo dashboard")
    parser.add_argument("--port", type=int, default=5173)
    parser.add_argument("--open", action="store_true", help="Open the dashboard in the default browser")
    args = parser.parse_args()
    if not (DIST / "index.html").is_file():
        parser.exit(1, "Frontend build missing. Run npm run build first.\n")

    handler = partial(DashboardHandler, directory=str(DIST))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        address = f"http://127.0.0.1:{server.server_port}/"
        print(address, flush=True)
        if args.open:
            webbrowser.open(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
