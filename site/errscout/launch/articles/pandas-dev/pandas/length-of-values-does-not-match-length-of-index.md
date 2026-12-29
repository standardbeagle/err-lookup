Start by asking whether the values belong to the rows. If they do, some got lost on the way, so look for a filter, a `dropna()`, or a loop that skipped one. If the values are really a separate result, like what you get from `unique()`, give them a table of their own: `pd.DataFrame({'cities': df['city'].unique()})`.

When you assign a list, a tuple or an array to a column, pandas lines it up by position, so it needs exactly one item for each row. In our script `unique()` gives 2 cities and the frame has 3 rows, so that was never going to fit.

A `pd.Series` plays by different rules. It gets matched by index label, so nobody checks its length, and that can hide a mistake. We put a Series of 4 on 3 rows and the last value was dropped without a word. On a frame labelled 10, 11 and 12, a plain `pd.Series([1, 2, 3])` filled every row with `NaN`. You can use label matching on purpose, though. If you want a short list in the first rows and `NaN` in the rest, give it the labels: `pd.Series(values, index=df.index[:len(values)])`.

If you make the same slip inside `pd.DataFrame({...})`, it says `All arrays must be of the same length`. And a frame that has columns but no rows yet will take a list of any length. Ours went from none to 2.
