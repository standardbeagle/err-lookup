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


def put(value, **kw):
    df = pd.DataFrame({'a': [1, 2, 3]}, **kw)
    df['b'] = value
    return df['b'].tolist()
show("df['b'] = [1, 2]", lambda: put([1, 2]))
show("df['b'] = [1, 2, 3, 4]", lambda: put([1, 2, 3, 4]))
show("df['b'] = [7]", lambda: put([7]))
show("df['b'] = 7", lambda: put(7))
show("df['b'] = []", lambda: put([]))
show("df['b'] = np.array([1, 2])", lambda: put(np.array([1, 2])))
show("df['b'] = (1, 2)", lambda: put((1, 2)))
show("df['b'] = {1, 2, 3}", lambda: put({1, 2, 3}))
show("df['b'] = 'xy'", lambda: put('xy'))
show("df['b'] = pd.Series([1, 2])", lambda: put(pd.Series([1, 2])))
show("df['b'] = pd.Series([1, 2, 3, 4])", lambda: put(pd.Series([1, 2, 3, 4])))
show("df['b'] = pd.Series([1, 2, 3]), where df has the index 10, 11, 12", lambda: put(pd.Series([1, 2, 3]), index=[10, 11, 12]))
def first_two():
    df = pd.DataFrame({'a': [1, 2, 3]}, index=[10, 11, 12]); df['b'] = pd.Series([1, 2], index=df.index[:2]); return df['b'].tolist()
show("df['b'] = pd.Series([1, 2], index=df.index[:2]), same df", first_two)
def assign():
    df = pd.DataFrame({'a': [1, 2, 3]}); return df.assign(b=[1, 2])
show("df.assign(b=[1, 2])", assign)
def ins():
    df = pd.DataFrame({'a': [1, 2, 3]}); df.insert(1, 'b', [1, 2])
show("df.insert(1, 'b', [1, 2])", ins)
def loc():
    df = pd.DataFrame({'a': [1, 2, 3]}); df.loc[:, 'b'] = [1, 2]
show("df.loc[:, 'b'] = [1, 2]", loc)
show("pd.DataFrame({'a': [1, 2, 3], 'b': [1, 2]})", lambda: pd.DataFrame({'a': [1, 2, 3], 'b': [1, 2]}))
show("pd.Series([1, 2], index=['x', 'y', 'z'])", lambda: pd.Series([1, 2], index=['x', 'y', 'z']))
def empty():
    df = pd.DataFrame(columns=['a']); df['b'] = [1, 2]; return df.to_dict('list')
show("df['b'] = [1, 2] on a frame with columns and no rows", empty)
