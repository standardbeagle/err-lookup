FIX TERMS: pd.DataFrame; pd.Series

THE FIX IN WORDS:
The first number is how many values you gave, the second is how many rows the frame has. If the values are a result of their own, like the output of unique(), put them in a frame of their own: pd.DataFrame({'cities': df['city'].unique()}). If they were meant to line up with the rows, find out where some were lost. Wrap a short list in pd.Series only if NaN in the leftover rows is what you want.

CAUSE:
cause: a list, tuple or array assigned to a column is matched by position, so it needs exactly one item per row. in our script unique() gives 2 cities and the frame has 3 rows
a pd.Series is matched by index label and never raises this. that can hide a mistake: a Series of 4 on a frame of 3 rows lost its last value without a word, and one whose labels didn't match gave NaN in all rows

STORIES:
- a list with one item, [7], fails too. the bare value 7 fills every row
- the same mistake inside pd.DataFrame({...}) has other words: All arrays must be of the same length
- a frame with columns but no rows takes a list of any length. ours went from no rows to 2
- df.assign, df.insert and df.loc[:, 'b'] give the same message
- a set of the right size is refused too, TypeError: 'set' type is unordered
