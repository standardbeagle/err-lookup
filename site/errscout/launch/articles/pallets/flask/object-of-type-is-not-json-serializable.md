`jsonify` or `json.dumps` was given a value it can't write, and the message names its type. Convert the value first: call `.tolist()` for a NumPy array, `.item()` for a single NumPy number, `list()` for a set, `.decode()` for bytes that hold text, or build a dict of the fields you want for an object of your own.

JSON only covers text, numbers, true and false, null, lists, and objects. Flask adds dates, `Decimal`, `UUID`, and dataclasses on top of what Python's `json` can write, and anything else stops with this error. In the script we ran, the array is what actually fails, and on Python 3.14 the line right under the message says which key: `when serializing dict item 'scores'`.

If these values turn up all over an app, write the rule once. `json.dumps(data, default=convert)` calls your function for every type it doesn't know, and Flask takes the same function in a `DefaultJSONProvider` subclass, set as `app.json`. The last row of the table ran both; the code is in `cases.py` below it.

We also ran a few other types through it. `jsonify` writes a `Decimal` as a string, `"1.10"`, so the other side has to turn it back into a number. With NumPy numbers, `np.float64` passes right through, while `np.float32` and `np.int64` don't. A `datetime` works in `jsonify` and fails in Python's own `json.dumps` with the same message, so if a date is what fails, go look for a `json.dumps`.
