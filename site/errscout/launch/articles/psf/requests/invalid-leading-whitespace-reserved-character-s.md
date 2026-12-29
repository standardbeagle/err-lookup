Call `.strip()` on the value before you put it in the header. Most of the time it's a token you read from a file or a secret, and there's still a newline sitting on the end. You can check, because the message prints the value: ours ends with `'Bearer abc123\n'`. Look for `\n`, `\r` or a space in front. One more thing, though. If it's a token, it's now in your logs, so replace it if other people can read them.

`requests` is being careful here. A newline in a header value would start a whole new header line, so it raises `InvalidHeader` before it sends anything. A space or a tab in front gets refused as well, but a space at the end doesn't. The server got `'abc '` from us with the space still on it.

If you're encoding a long value with `base64.encodebytes()`, `strip()` won't be enough, because that function puts in a newline after every 76 characters and not only at the end. Use `base64.b64encode()`, which doesn't add any. When we did, the server got the value in one piece.

If you pass a number you get a different message, `"must be of type str or bytes"`. And if you pass `None`, there's no error at all, and no header either.
