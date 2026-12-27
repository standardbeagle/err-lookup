FIX TERMS: .strip()

THE FIX IN WORDS:
Call .strip() on the value before it goes in the header. The usual cause is a token read from a file or a secret with a newline still on the end. The value is printed at the end of the message, so look there for \n, \r or a space in front.

CAUSE:
cause: a newline in a header value would start a new header line, so requests refuses it before sending anything
the message prints the value. if it's a token, the token is now in the logs, so replace it if other people can read them

STORIES:
- base64.encodebytes() puts a newline after every 76 characters and one at the end, so strip() isn't enough for a long value. base64.b64encode() adds none, and the server got the value whole
- a space at the end is let through, and the server got 'abc ' with the space. a space or tab in front is refused
- bytes are checked the same way, b'abc\n' fails too
- if the message says "header name" and not "header value", it's the key: 'X-Test:' with the colon left on, or a space in front of the name
- a number gives another message, "must be of type str or bytes", and None sends no header at all, without an error
- curly quotes pasted around a token get past this check and fail later with UnicodeEncodeError
