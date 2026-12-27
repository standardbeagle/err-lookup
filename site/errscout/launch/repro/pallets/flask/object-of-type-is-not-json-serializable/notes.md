FIX TERMS: .tolist(); .item()

THE FIX IN WORDS:
Convert the value before it reaches jsonify: .tolist() for a NumPy array, .item() for a single NumPy number, list() for a set, .decode() for bytes, and a dict of the fields you want for an object of your own. The type is named in the message.

CAUSE:
cause: JSON has text, numbers, true and false, null, lists and objects. Flask adds dates, Decimal, UUID and dataclasses on top of what Python's json can write. anything else stops with this error
in our script the array is what fails, and the line under the message says which key: when serializing dict item 'scores'

STORIES:
- a datetime works in jsonify and fails in Python's own json.dumps with the same message. so if a date is what fails, look for a json.dumps
- np.float64 passes and np.float32 doesn't. np.int64 doesn't either
- np.bool_(True) fails with Object of type bool is not JSON serializable, which reads like nonsense because a Python bool is fine. it's NumPy's bool
- jsonify writes a Decimal as a string, "1.10", so the other side has to turn it back into a number
- jsonify writes a datetime as Fri, 02 Jan 2026 00:00:00 GMT, not in ISO format. call isoformat() yourself if you want that
- datetime.time and timedelta fail in both, although datetime and date work in Flask
