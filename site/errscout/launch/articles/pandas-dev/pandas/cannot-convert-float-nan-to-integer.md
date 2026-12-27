We ran `.apply(int)` on a number column with a missing value and hit `ValueError: cannot convert float NaN to integer`. To keep the gap, use the nullable type `df['qty'].astype('Int64')` with a capital `I`; to replace it, use `fillna(0).astype(int)`; to lose those rows, start with `df = df.dropna(subset=['qty'])`.

That happens because a missing value in a number column gets stored as `NaN`, and `NaN` is a float. `int()` has no integer to give back for it, so `.apply(int)` stops at the first gap. The column was `float64` all along, too: `pd.Series([3, None, 5])` is `float64`, the whole numbers included. And `fillna(0)` turns "we don't know" into a real zero, which pulls the average down.

Dropping the gaps from the column alone doesn't work. `df['qty'] = df['qty'].dropna().astype(int)` raises nothing, but pandas matches the values back by index and the `NaN` returns.

An `int64` column can end up as `float64` after a left merge where one row had no match, which is one way to get a `NaN` you never put there. The error message itself comes from Python: `int(float('nan'))` without pandas gives it, and so do `round()` and `math.floor()`. In our run, numpy's own `astype(int)` on an array with `NaN` raised no error, only a `RuntimeWarning`, and turned the `NaN` into the smallest `int64` there is. That was on an x86-64 machine, and NumPy doesn't promise the same number on others.
