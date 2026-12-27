import json
import warnings
import numpy as np
import pandas as pd

warnings.simplefilter('ignore')
on = 'pandas ' + pd.__version__
def show(call, run):
    try:
        result = 'no error: ' + ' '.join(repr(run()).split())
    except Exception as e:
        result = f'{type(e).__name__}: {e}'
    print(json.dumps({'on': on, 'call': call, 'result': result}))


import math
s = pd.Series([3, None, 5])
show("pd.Series([3, None, 5]).dtype", lambda: str(s.dtype))
show("int(float('nan'))", lambda: int(float('nan')))
show("round(float('nan'))", lambda: round(float('nan')))
show("math.floor(float('nan'))", lambda: math.floor(float('nan')))
show("int(float('inf'))", lambda: int(float('inf')))
show("int(pd.NA)", lambda: int(pd.NA))
show("s.apply(int)", lambda: s.apply(int))
show("s.map(int, na_action='ignore')", lambda: s.map(int, na_action='ignore').tolist())
show("s.astype(int)", lambda: s.astype(int))
show("s.astype('Int64')", lambda: s.astype('Int64').tolist())
show("s.fillna(0).astype(int)", lambda: s.fillna(0).astype(int).tolist())
show("s.dropna().astype(int)", lambda: s.dropna().astype(int).tolist())
def drop_column():
    df = pd.DataFrame({'qty': [3, None, 5]}); df['qty'] = df['qty'].dropna().astype(int); return df['qty'].tolist()
show("df['qty'] = df['qty'].dropna().astype(int)", drop_column)
def drop_rows():
    df = pd.DataFrame({'qty': [3, None, 5]}).dropna(subset=['qty']); df['qty'] = df['qty'].astype(int); return df['qty'].tolist()
show("df = df.dropna(subset=['qty']), then df['qty'] = df['qty'].astype(int)", drop_rows)
show("pd.Series([3.5, None]).astype('Int64')", lambda: pd.Series([3.5, None]).astype('Int64').tolist())
show("pd.Series([3.5, None]).round().astype('Int64')", lambda: pd.Series([3.5, None]).round().astype('Int64').tolist())
show("pd.Series(['3', '', '5']).astype(int)", lambda: pd.Series(['3', '', '5']).astype(int))
show("pd.to_numeric(pd.Series(['3', '', '5'])).astype('Int64')", lambda: pd.to_numeric(pd.Series(['3', '', '5'])).astype('Int64').tolist())
a = pd.DataFrame({'id': [1, 2]}); b = pd.DataFrame({'id': [1], 'qty': [7]})
show("dtype of qty after a left merge with one unmatched row", lambda: str(a.merge(b, how='left').qty.dtype))
show("dtype of qty before that merge", lambda: str(b.qty.dtype))
show("np.array([1.0, np.nan]).astype(int)[1] == np.iinfo(int).min", lambda: bool(np.array([1.0, np.nan]).astype(int)[1] == np.iinfo(int).min))
def warned():
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter('always')
        np.array([1.0, np.nan]).astype(int)
    return [f'{x.category.__name__}: {x.message}' for x in w]
show("the warnings that conversion prints", warned)
