We ran `localhost:8080/health` without a scheme and hit that `InvalidSchema` error. Put `http://` or `https://` in front of the host; if it looks right already, print `repr(url)` and check for quote marks, a byte order mark, or a missing first letter. `requests` can't fetch `ftp://` or `file://`, so use something else for those.

`requests` picks an adapter by how the URL starts and has one for `http://` and one for `https://`. `localhost:8080/health` starts with neither. The port matters here: `example.com/api` with no port raises `MissingSchema` instead and suggests `https://`. The check for a missing scheme gets skipped if there's a colon and the URL doesn't start with `http`, and the colon before a port is enough.

A config-file URL with quote marks still on, `'"https://example.com"'`, gives the same message with two sets of quotes, easy to miss. So does `ttps://example.com`, when a copy and paste drops the first letter.
