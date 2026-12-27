FIX TERMS: http://; repr(url)

THE FIX IN WORDS:
If the URL has no http:// or https:// in front of the host, add it. If it looks right already, print repr(url) and look for quote marks, a byte order mark or a missing first letter. If it starts with ftp:// or file://, requests can't fetch it, so use something else for that URL.

CAUSE:
cause: requests picks an adapter by how the URL starts, has one for http:// and one for https://. localhost:8080/health starts with neither
port matters: example.com/api with no port gives another error, MissingSchema, and that one suggests https://. check for a missing scheme is skipped if there's a colon and the URL doesn't start with http, and the colon before a port is enough

STORIES:
- checking urlparse(url).scheme before the call doesn't catch it. for localhost:8080/health it returns 'localhost', so the check passes and the request still fails
- URL out of a config file with quote marks still on it, '"https://example.com"': same message. the quotes show up in the message, two sets, easy to miss
- byte order mark at the front, '\ufeffhttps://example.com': same message, shows as \ufeff. a leading space or newline is fine, requests drops it
- capital HTTPS:// is fine
- first letter lost in a copy and paste, ttps://example.com: same message
