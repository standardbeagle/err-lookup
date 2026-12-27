FIX TERMS: SERVER_NAME; PREFERRED_URL_SCHEME

THE FIX IN WORDS:
Set SERVER_NAME in the app's config, and PREFERRED_URL_SCHEME to https if you want https links.

CAUSE:
cause: in a request Flask takes the host from the request. script, CLI command, background job: no request, nowhere to get it

STORIES:
- _external=False: expected it to avoid the error, relative link needs no host. same error, SERVER_NAME is checked first. with SERVER_NAME set it gives /u/1
- test_request_context() gets past the error, but gives /u/1, and with _external=True gives http://localhost/u/1. no use in an email
- no app_context() at all: different error, "Working outside of application context." with app_context() added you get this one, if SERVER_NAME is not set
- worried SERVER_NAME makes the site refuse other hosts: a request for another host still got a 200 on Flask 3.1.3
- without PREFERRED_URL_SCHEME the link comes out as http://example.com/u/1, with it set to https it's https://example.com/u/1
