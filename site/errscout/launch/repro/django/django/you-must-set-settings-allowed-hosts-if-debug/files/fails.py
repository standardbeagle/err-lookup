import sys
from django.conf import settings
from django.core.management import execute_from_command_line

settings.configure(
    DEBUG=False,
    ROOT_URLCONF=__name__,
    SECRET_KEY='only-for-this-demo',
)
urlpatterns = []

execute_from_command_line(sys.argv)
