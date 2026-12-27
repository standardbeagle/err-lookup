FIX TERMS: astype('Int64'); fillna; dropna

THE FIX IN WORDS:
To keep the gap, use the nullable type: df['qty'].astype('Int64'), with a capital I. To replace it, use fillna(0).astype(int). To lose those rows, use dropna() before astype(int).

CAUSE:
cause: a missing value in a number column is stored as NaN, and NaN is a float. int() has no integer to give back for it, so .apply(int) stops at the first gap
the column was float64 all along: pd.Series([3, None, 5]) is float64, the whole numbers too
fillna(0) turns 'we don't know' into zero, and sums and averages will count it

STORIES:
- the message comes from Python itself: int(float('nan')) without pandas gives it, and so do round() and math.floor()
- astype(int) on the same column gives a longer message from pandas, IntCastingNaNError: Cannot convert non-finite values (NA or inf) to integer. same cause, same fix
- an int64 column turned into float64 after a left merge where one row had no match. that is one way to get a NaN you never put there
- numpy's own astype(int) on an array with NaN raised no error in our run, only a RuntimeWarning. the NaN became the smallest int64 there is
- astype('Int64') refuses a column with 3.5 in it, TypeError: cannot safely cast non-equivalent object to int64. round() first and it works
