There is no row or column at the position you asked for. Print `df.shape` first. If it has no rows, a filter probably matched nothing, so check `df.empty` before you take `iloc[0]`. If the number you passed is a label from the index and not a position, use `.loc`.

`.iloc` goes by position, from `0` to `len(df) - 1`. In our test, the filter for Paris matched no order, so there wasn't even a row `0` to take. Counting back from the end follows the same rule: `iloc[-1]` gives you the last row, while `iloc[-4]` on three rows fails just like `iloc[3]`.

It can be a column too. `df.iloc[:, 1]` on a frame with one column gives this same message. If a file you just read has fewer columns than you expect, look at the separator you passed to `read_csv`.

Keep an eye on the index itself, because it can show `10`, `11`, `12` on a frame of three rows. On that frame, `iloc[10]` fails and `loc[10]` works. Assigning to a row that isn't there says `iloc cannot enlarge its target object`, and `iat` says `index 3 is out of bounds for axis 0 with size 3`.
