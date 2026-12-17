"""Serve the fixed studio, guide and edition on one explicitly selected local interface."""

import argparse
import ipaddress
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import time
from urllib.parse import urlsplit


def run():
    args_parser = argparse.ArgumentParser()
    args_parser.add_argument("--network", required=True, help="Local interface IP/prefix, for example 192.168.1.5/24")
    args_parser.add_argument("--port", type=int, default=4186)
    args_parser.add_argument("--duration", type=int, default=45, help="Minutes")
    args = args_parser.parse_args()
    interface = ipaddress.IPv4Interface(args.network)
    private_ranges = tuple(ipaddress.IPv4Network(block) for block in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
    if not interface.ip.is_loopback and not any(interface.network.subnet_of(block) for block in private_ranges):
        args_parser.error("Choose a private non-guest LAN IPv4 interface and its actual prefix.")
    if not 1 <= args.duration <= 120 or not 1024 <= args.port <= 65535:
        args_parser.error("Invalid duration or port.")
    root = Path(__file__).resolve().parent
    pages = {
        "/": ("Formula-Analysis-Studio.html", "text/html"),
        "/guide": ("mobile-guide.html", "text/html"),
        "/edition.json": ("EDITION.json", "application/json"),
        "/Art/twilight-catenary-0.png": ("Art/twilight-catenary-0.png", "image/png"),
        "/Art/constant-width-moon-0.png": ("Art/constant-width-moon-0.png", "image/png"),
        "/Art/cassini-loom-0.png": ("Art/cassini-loom-0.png", "image/png"),
        "/Art/seasonal-shadow-0.png": ("Art/seasonal-shadow-0.png", "image/png"),
        "/Art/cycloid-race-0.png": ("Art/cycloid-race-0.png", "image/png"),
        "/Art/polar-crossing-0.png": ("Art/polar-crossing-0.png", "image/png"),
    }
    response = {url: ((root / filename).read_bytes(), content_type) for url, (filename, content_type) in pages.items()}

    class StudioHandler(BaseHTTPRequestHandler):
        def send_page(self, body=True):
            address = ipaddress.IPv4Address(self.client_address[0])
            if address not in interface.network:
                self.send_error(403)
                return
            page = response.get(urlsplit(self.path).path)
            if page is None:
                self.send_error(404)
                return
            contents, content_type = page
            self.send_response(200)
            self.send_header("Content-Type", content_type if content_type == "image/png" else content_type + "; charset=utf-8")
            self.send_header("Content-Length", str(len(contents)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.end_headers()
            if body:
                self.wfile.write(contents)

        def do_GET(self):
            self.send_page()

        def do_HEAD(self):
            self.send_page(body=False)

    with ThreadingHTTPServer((str(interface.ip), args.port), StudioHandler) as server:
        server.timeout = 1
        print(f"Safari operation: http://{interface.ip}:{args.port}/", flush=True)
        print(f"Static guide:     http://{interface.ip}:{args.port}/guide", flush=True)
        print(f"Auto-stop: {args.duration} minutes. Stop now: Ctrl+C.", flush=True)
        stop = time.monotonic() + 60 * args.duration
        try:
            while time.monotonic() < stop:
                server.handle_request()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    run()
