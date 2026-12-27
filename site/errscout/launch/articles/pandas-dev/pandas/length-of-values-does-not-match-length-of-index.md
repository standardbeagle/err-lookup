Put a separate result like `unique()` in its own frame: `pd.DataFrame({'cities': df['city'].unique()})`. The first number is the values you gave; the second is the frame's rows. If they should line up with the rows, track down where some got lost. Wrap a short list in `pd.Series` only if you want `NaN` in the leftover rows.

A list, tuple, or array assigned to a column matches by position, so it needs exactly one item per row. In our script, `unique()` gives 2 cities while the frame has 3 rows. A `pd.Series` matches by index label and never raises this, which can hide a mistake: a Series of 4 on 3 rows dropped its last value without a word, and mismatched labels filled every row with `NaN`.

Inside `pd.DataFrame({...})`, the same slip says `All arrays must be of the same length`. A frame with columns but no rows takes any list length; ours went from none to 2.
