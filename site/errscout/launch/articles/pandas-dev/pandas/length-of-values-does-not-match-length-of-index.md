The first number is how many values you gave, the second is how many rows the frame has. If the values belong to the rows, track down where some got lost: a filter, a `dropna()`, a loop that skipped one. If they are a separate result, like `unique()`, put them in a frame of their own: `pd.DataFrame({'cities': df['city'].unique()})`.

A list, tuple, or array assigned to a column matches by position, so it needs exactly one item per row. In our script, `unique()` gives 2 cities while the frame has 3 rows.

A `pd.Series` matches by index label instead, so its length isn't checked, and that can hide a mistake. A Series of 4 on 3 rows dropped its last value without a word. On a frame labelled 10, 11 and 12, a plain `pd.Series([1, 2, 3])` filled every row with `NaN`. If you do want a short list in the first rows and `NaN` in the rest, give it the labels: `pd.Series(values, index=df.index[:len(values)])`.

Inside `pd.DataFrame({...})`, the same slip says `All arrays must be of the same length`. A frame with columns but no rows takes any list length; ours went from none to 2.
