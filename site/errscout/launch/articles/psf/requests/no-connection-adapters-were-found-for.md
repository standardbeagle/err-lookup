Put `http://` or `https://` in front of the host. We got this `InvalidSchema` error from `localhost:8080/health`, which has neither. If your URL already looks right, print `repr(url)` and look for quote marks, a byte order mark, or a missing first letter. If you're after `ftp://` or `file://`, `requests` can't fetch those, so you'll need something else.

`requests` picks an adapter by looking at how the URL starts. What's odd is that the port makes a difference here. Leave the scheme off `example.com/api` and you get a much friendlier `MissingSchema` error that suggests `https://`. But if there's a colon in there and the URL doesn't start with `http`, that check gets skipped, and the colon before a port is enough.

Another one that's easy to miss is a URL from a config file with its quote marks still on. `'"https://example.com"'` gives you the same message with two sets of quotes around it. So does `ttps://example.com`, when a copy and paste drops the first letter.
