"""Small local web server for testing on this PC and on phones on the same Wi-Fi."""
import http.server
import os
import socket
import sys
import threading
import webbrowser

PORT = 8000
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


class Handler(http.server.SimpleHTTPRequestHandler):
    # Set explicitly: some Windows PCs report .js files with the wrong type
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".webmanifest": "application/manifest+json",
        ".wav": "audio/wav",
        ".woff2": "font/woff2",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # always test the newest files
        super().end_headers()

    def log_message(self, *args):
        pass


def lan_address():
    """Finds this PC's Wi-Fi/LAN address. Nothing is actually sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.168.0.1", 9))
            return s.getsockname()[0]
        except OSError:
            return None


try:
    server = http.server.ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
except OSError:
    sys.exit(f"Port {PORT} is already in use. Is the server already running in another window?")

ip = lan_address()
print("\n  Xmas Survivors test server\n")
print(f"  On this PC:             http://localhost:{PORT}")
if ip:
    print(f"  Phone on the same Wi-Fi: http://{ip}:{PORT}")
print("\n  Close this window or press Ctrl+C to stop.\n", flush=True)

if "--no-browser" not in sys.argv:
    threading.Timer(0.5, webbrowser.open, [f"http://localhost:{PORT}"]).start()
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
