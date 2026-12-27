import os
from django.conf import settings

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'mysettings')
print(settings.TIME_ZONE)
