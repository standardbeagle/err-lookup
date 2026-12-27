import base64
import http.server
import json
import threading
import requests

class Echo(http.server.BaseHTTPRequestHandler):
    """Says which X-Test header reached the server."""
    def do_GET(self):
        value = self.headers.get('X-Test')
        body = b'no X-Test header' if value is None else ascii(value).encode()
        self.send_response(200); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *args): pass

server = http.server.HTTPServer(('127.0.0.1', 0), Echo)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'
on = 'requests ' + requests.__version__
long = b'user:a-password-that-is-long-enough-to-make-base64-wrap-its-lines'
cases = {
    "'abc'": {'X-Test': 'abc'},
    "'abc\\n', a newline at the end": {'X-Test': 'abc\n'},
    "'abc\\r\\n'": {'X-Test': 'abc\r\n'},
    "'a\\nb', a newline inside": {'X-Test': 'a\nb'},
    "' abc', a space in front": {'X-Test': ' abc'},
    "'abc ', a space at the end": {'X-Test': 'abc '},
    "'\\tabc', a tab in front": {'X-Test': '\tabc'},
    "'', empty": {'X-Test': ''},
    "b'abc\\n', bytes": {'X-Test': b'abc\n'},
    "base64.encodebytes(...).decode()": {'X-Test': base64.encodebytes(long).decode()},
    "base64.b64encode(...).decode()": {'X-Test': base64.b64encode(long).decode()},
    "123, a number": {'X-Test': 123},
    "None": {'X-Test': None},
    "'\\u201cabc\\u201d', curly quotes": {'X-Test': '\u201cabc\u201d'},
    "the name 'X-Test:' with a colon": {'X-Test:': 'abc'},
    "the name ' X-Test' with a space in front": {' X-Test': 'abc'},
}
for call, headers in cases.items():
    try:
        result = 'server got ' + requests.get(url, headers=headers, timeout=5).text
    except Exception as e:
        result = f'{type(e).__name__}: {ascii(str(e))[1:-1]}'
    print(json.dumps({'on': on, 'call': call, 'result': result}))
