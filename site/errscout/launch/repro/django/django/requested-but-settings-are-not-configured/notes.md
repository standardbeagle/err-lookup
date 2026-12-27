FIX TERMS: DJANGO_SETTINGS_MODULE

THE FIX IN WORDS:
Tell Django where the settings are before you read one: os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'mysettings'), with the dotted name of your settings module and no .py. If the script uses models, call django.setup() after that. Or run it through manage.py shell, which sets the variable for you.

CAUSE:
cause: manage.py sets this variable, and a script you start with plain python doesn't. importing settings is fine, the error comes with the first setting you read
models read settings too, so from ... import User fails the same way with Requested setting INSTALLED_APPS, though your code never mentions that

STORIES:
- with the variable set but no django.setup(), importing a model gives the next error: AppRegistryNotReady: Apps aren't loaded yet
- importing your own settings file directly doesn't help, django.conf.settings still knows nothing of it
- mysettings.py with the .py gives ModuleNotFoundError: No module named 'mysettings.py'; 'mysettings' is not a package
- an empty variable counts as not set, same error
- settings.configure(TIME_ZONE='UTC') works without any file, but only before the first setting is read. after that it's RuntimeError: Settings already configured
