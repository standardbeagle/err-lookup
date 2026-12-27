import json, os, subprocess, sys
from importlib.metadata import version

on = 'Django ' + version('django')
user = 'from django.contrib.auth.models import User'
apps = "INSTALLED_APPS=['django.contrib.auth', 'django.contrib.contenttypes']"
def show(call, code, module=None):
    env = {k: v for k, v in os.environ.items() if k != 'DJANGO_SETTINGS_MODULE'}
    if module is not None:
        env['DJANGO_SETTINGS_MODULE'] = module
    r = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True, env=env)
    print(json.dumps({'on': on, 'call': call, 'result': r.stdout.strip() if r.returncode == 0 else r.stderr.strip().splitlines()[-1]}))
get = 'from django.conf import settings; print(settings.TIME_ZONE)'
show('import settings and read nothing', "from django.conf import settings; print('no error')")
show('read a setting', get)
show('read settings.DEBUG', 'from django.conf import settings; print(settings.DEBUG)')
show('DJANGO_SETTINGS_MODULE=mysettings', get, 'mysettings')
show('DJANGO_SETTINGS_MODULE=mysettings.py', get, 'mysettings.py')
show('DJANGO_SETTINGS_MODULE=missing', get, 'missing')
show('DJANGO_SETTINGS_MODULE set to nothing', get, '')
show("settings.configure(TIME_ZONE='UTC') first", "from django.conf import settings; settings.configure(TIME_ZONE='UTC'); print(settings.TIME_ZONE)")
show('settings.configure() after a setting was read', "from django.conf import settings; settings.TIME_ZONE; settings.configure()", 'mysettings')
show('import mysettings directly, then read django.conf.settings', 'import mysettings; ' + get)
show('import the User model', user)
show('import the User model, settings configured, no django.setup()', f'from django.conf import settings; settings.configure({apps}); {user}')
show('import the User model after django.setup()', f"import django; from django.conf import settings; settings.configure({apps}); django.setup(); {user}; print(User.__name__)")
show('django.setup() with no settings', 'import django; django.setup()')
show('python manage.py shell -c, on a manage.py that sets the variable', "import os; os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'mysettings'); from django.core.management import execute_from_command_line; execute_from_command_line(['manage.py', 'shell', '--no-imports', '-c', 'from django.conf import settings; print(settings.TIME_ZONE)'])")
