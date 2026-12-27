import json
from urllib.parse import urlparse
import requests

class Reached(Exception):
    """Requests accepted the URL and was about to connect."""

def stop(*args, **kwargs):
    raise Reached

requests.adapters.HTTPAdapter.send = stop
on = 'requests ' + requests.__version__
urls = [
    'localhost:8080/health', '127.0.0.1:8080', 'example.com:8080', 'example.com/api', '//example.com/api',
    '"https://example.com"', '\ufeffhttps://example.com', ' https://example.com', '\nhttps://example.com',
    'HTTPS://example.com', 'ttps://example.com', 'https:/example.com', 'ftp://example.com/f', 'file:///etc/hostname',
]
def show(call, result):
    print(json.dumps({'on': on, 'call': call, 'result': result}))

for url in urls:
    try:
        requests.get(url)
    except Reached:
        show(ascii(url), 'HTTP adapter picked; we stopped before connecting')
    except Exception as e:
        show(ascii(url), f'{type(e).__name__}: {ascii(str(e))[1:-1]}')
show("urlparse('localhost:8080/health').scheme", repr(urlparse('localhost:8080/health').scheme))
