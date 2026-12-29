If your dict is one row, put it in a list: `pd.DataFrame([user])`. You can also pass `index=[0]` next to the dict and get the same single row. If you'd rather have one row for each key, use `pd.DataFrame(user.items(), columns=["key", "value"])`.

When you give pandas a dict of columns, it counts the rows by looking at the lists inside. Yours only has single values, like a name or a number, so there's nothing to count. It only takes one list to fix that. `{"a": [1, 2], "b": 3}` works, and the 3 gets repeated on both rows. A string counts as one value too and not as a list of letters, so `{"a": "text"}` gives you the same error.

You can get here without ever writing a dict. `pd.read_json` on a flat object like `{"a": 1, "b": 2}` says exactly the same thing. For one row, parse it yourself with `pd.DataFrame([json.loads(text)])`, or pass `typ="series"` if a Series will do.

`pd.Series(d).to_frame().T` builds one row too. But if you have a number and a string in there, every column comes out as `object`, while the list version keeps `int64` for the number.
