FIX TERMS: pd.DataFrame([user]); index=[0]

THE FIX IN WORDS:
If the dict is one row, put it in a list: pd.DataFrame([user]). index=[0] next to the dict gives the same single row. If you want one row per key instead, use pd.DataFrame(user.items(), columns=["key", "value"]).

CAUSE:
cause: in a dict of columns, pandas takes the number of rows from the lists in it. here every value is a single one (a name, a number), so there is nothing to count and it asks for an index
one list among the values is enough: {"a": [1, 2], "b": 3} works, the 3 is repeated on both rows

STORIES:
- a string counts as a single value and not as a list of letters, so {"a": "text"} gives the same error
- pd.read_json on a flat object, {"a": 1, "b": 2}, gives the same message although you never passed a dict. typ="series" reads it
- index=[0, 1, 2] with single values gives three identical rows
- an empty list among the values: no error, and you get an empty frame. {"a": [], "b": 3} has columns a and b and no rows, the 3 is gone
- pd.Series(d).to_frame().T also gives one row, but with a number and a string in it every column comes out as object. the list form keeps int64 for the number
