Print `df.shape` first, to see what you really have. If there are no rows, a filter probably matched nothing, so check `df.empty` before you take `iloc[0]`. If the number you passed is a label from the index and not a position, use `.loc`.

`.iloc` counts positions, from `0` up to `len(df) - 1`. In our test we filtered for Paris and no order matched, so there wasn't even a row `0` to take. Counting back from the end works the same way. `iloc[-1]` gives you the last row, but `iloc[-4]` on three rows fails just like `iloc[3]`.

It can also be a column. `df.iloc[:, 1]` on a frame with one column gives you this same message. If you just read a file and it has fewer columns than you expected, check the separator you passed to `read_csv`.

Keep an eye on the index, too, because it can show `10`, `11`, `12` on a frame that only has three rows. There `iloc[10]` fails and `loc[10]` works. If you assign to a row that isn't there, you get `iloc cannot enlarge its target object`, and `iat` says `index 3 is out of bounds for axis 0 with size 3`.
