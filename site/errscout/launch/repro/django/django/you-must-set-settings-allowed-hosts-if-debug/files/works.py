import sys
from django.conf import settings
from django.core.management import execute_from_command_line

settings.configure(
    DEBUG=False,
    ALLOWED_HOSTS=['localhost', '127.0.0.1', 'example.com'],
    ROOT_URLCONF=__name__,
    SECRET_KEY='only-for-this-demo',
)
urlpatterns = []

execute_from_command_line(sys.argv)
