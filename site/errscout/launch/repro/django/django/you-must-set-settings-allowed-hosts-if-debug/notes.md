FIX TERMS: ALLOWED_HOSTS

THE FIX IN WORDS:
List the names your site is reached by: ALLOWED_HOSTS = ['example.com', 'www.example.com']. Host names only, no https:// and no port. Add 'localhost' if you also open it on your own machine. If you only wanted to develop, set DEBUG = True.

CAUSE:
cause: Django checks the Host header of each request against this list. with DEBUG = True and an empty list it lets localhost and 127.0.0.1 in. with DEBUG = False and an empty list it would refuse everyone, so runserver doesn't start
getting past this error isn't the end of it: a wrong entry lets the server start and then every request gets a 400 Bad Request. 'https://example.com', 'example.com:8000' and '*.example.com' all did that in our run

STORIES:
- for all subdomains the entry starts with a dot, '.example.com'. it covers example.com too
- an empty environment variable: ''.split(',') gives [''], a list with one empty string. runserver starts, check --deploy says nothing, and each request gets a 400
- ['*'] accepts any host name, which switches the check off
- with DEBUG = True, opening the site from a phone by the computer's address, 192.168.1.20, gives a 400 as well
- as soon as the list has an entry, localhost isn't free any more, not even with DEBUG = True
- manage.py check --deploy warns about the empty list: security.W020
