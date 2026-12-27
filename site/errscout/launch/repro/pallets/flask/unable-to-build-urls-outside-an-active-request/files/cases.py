import json
from contextlib import nullcontext
from importlib.metadata import version
from flask import Flask, url_for

on = 'Flask ' + version('flask')

def make(**config):
    app = Flask(__name__)
    app.config.update(config)
    app.add_url_rule('/u/<int:id>', 'user', lambda id: 'ok')
    return app

def link(context, **kwargs):
    with context:
        return repr(url_for('user', id=1, **kwargs))

name = {'SERVER_NAME': 'example.com'}
cases = {
    'no context at all': lambda: link(nullcontext()),
    'app_context()': lambda: link(make().app_context()),
    'app_context(), _external=False': lambda: link(make().app_context(), _external=False),
    'app_context(), SERVER_NAME set': lambda: link(make(**name).app_context()),
    'app_context(), SERVER_NAME and https set': lambda: link(make(**name, PREFERRED_URL_SCHEME='https').app_context()),
    'app_context(), SERVER_NAME set, _external=False': lambda: link(make(**name).app_context(), _external=False),
    'test_request_context()': lambda: link(make().test_request_context()),
    'test_request_context(), _external=True': lambda: link(make().test_request_context(), _external=True),
    'SERVER_NAME set, request for another host': lambda: 'HTTP ' + str(make(**name).test_client().get('/u/1', headers={'Host': 'other.test'}).status_code),
}
for call, run in cases.items():
    try:
        result = run()
    except Exception as e:
        result = f'{type(e).__name__}: {str(e).splitlines()[0]}'
    print(json.dumps({'on': on, 'call': call, 'result': result}))
