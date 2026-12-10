"""성능 측정용 정적 서버: GitHub Pages 처럼 텍스트를 gzip 으로 보내고 Cache-Control: max-age=600 을 붙인다. 사용: python3 tests/perf/serve.py [포트]"""
import gzip, sys, os, mimetypes
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class H(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'max-age=600'); super().end_headers()
    def do_GET(self):
        path = self.translate_path(self.path.split('?')[0])
        if os.path.isdir(path): path = os.path.join(path, 'index.html')
        ct = mimetypes.guess_type(path)[0] or ''
        if os.path.isfile(path) and (ct.startswith('text/') or ct in ('application/javascript', 'text/javascript', 'application/json', 'image/svg+xml') or path.endswith(('.js', '.mjs', '.css', '.webmanifest'))) and 'gzip' in self.headers.get('Accept-Encoding', ''):
            data = gzip.compress(open(path, 'rb').read(), 6); self.send_response(200); self.send_header('Content-Type', 'text/javascript' if path.endswith(('.js', '.mjs')) else ct or 'application/octet-stream'); self.send_header('Content-Encoding', 'gzip'); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data); return
        super().do_GET()
ThreadingHTTPServer(('', int(sys.argv[1]) if len(sys.argv) > 1 else 5174), H).serve_forever()
