import json, os, subprocess, sys

if len(sys.argv) > 1:
    # One request against one pair of settings, in a process of its own.
    import logging
    import django
    from django.conf import settings
    from django.http import HttpResponse
    from django.test import RequestFactory
    from django.urls import path
    logging.disable()
    debug, hosts, host = json.loads(sys.argv[1])
    urlpatterns = [path('', lambda r: HttpResponse('ok'))]
    settings.configure(DEBUG=debug, ALLOWED_HOSTS=hosts, ROOT_URLCONF=__name__, SECRET_KEY='x', MIDDLEWARE=['django.middleware.common.CommonMiddleware'])
    django.setup()
    from django.core.handlers.wsgi import WSGIHandler
    status = []
    WSGIHandler()(RequestFactory().get('/', headers={'host': host}).environ, lambda s, h: status.append(s))
    print(status[0])
    sys.exit()

from importlib.metadata import version
on = 'Django ' + version('django')
for debug, hosts, host in [
    (False, [], 'localhost'), (True, [], 'localhost'), (True, [], 'app.localhost'), (True, [], '127.0.0.1:8000'), (True, [], '192.168.1.20'), (True, ['example.com'], 'localhost'),
    (False, ['localhost'], '127.0.0.1:8000'), (False, ['example.com'], 'example.com'), (False, ['example.com'], 'example.com:8000'), (False, ['example.com'], 'www.example.com'),
    (False, ['.example.com'], 'www.example.com'), (False, ['.example.com'], 'example.com'), (False, ['*.example.com'], 'www.example.com'),
    (False, ['https://example.com'], 'example.com'), (False, ['example.com:8000'], 'example.com:8000'), (False, ['example.com '], 'example.com'), (False, ['*'], 'anything.test'), (False, [''], 'example.com'),
]:
    r = subprocess.run([sys.executable, __file__, json.dumps([debug, hosts, host])], capture_output=True, text=True)
    print(json.dumps({'on': on, 'call': f'DEBUG={debug}, ALLOWED_HOSTS={hosts}, request for {host}', 'result': r.stdout.strip() or r.stderr.strip().splitlines()[-1]}))
def manage(hosts, *args):
    code = f"import sys\nfrom django.conf import settings\nurlpatterns = []\nsettings.configure(DEBUG=False, ALLOWED_HOSTS={hosts}, ROOT_URLCONF='__main__', SECRET_KEY='x')\nfrom django.core.management import execute_from_command_line\nexecute_from_command_line(['manage.py', *{list(args)}])"
    try:
        r = subprocess.run([sys.executable, '-u', '-c', code], capture_output=True, text=True, timeout=3)
    except subprocess.TimeoutExpired:
        return 'server starts'
    return next((l.strip() for l in (r.stdout + r.stderr).splitlines() if 'ALLOWED_HOSTS' in l), f'exit {r.returncode}, says nothing about ALLOWED_HOSTS')
for hosts in [], ['']:
    print(json.dumps({'on': on, 'call': f'ALLOWED_HOSTS={hosts}, manage.py runserver', 'result': manage(hosts, 'runserver', '--noreload')}))
    print(json.dumps({'on': on, 'call': f'ALLOWED_HOSTS={hosts}, manage.py check --deploy', 'result': manage(hosts, 'check', '--deploy')}))
print(json.dumps({'on': on, 'call': "''.split(',')", 'result': repr(''.split(','))}))
print(json.dumps({'on': on, 'call': "[h.strip() for h in ''.split(',') if h.strip()]", 'result': repr([h.strip() for h in ''.split(',') if h.strip()])}))
