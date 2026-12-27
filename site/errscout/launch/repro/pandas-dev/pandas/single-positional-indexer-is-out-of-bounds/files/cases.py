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


df = pd.DataFrame({'a': [1, 2, 3]}, index=[10, 11, 12])
show("df.iloc[2]['a']", lambda: int(df.iloc[2]['a']))
show("df.iloc[3], one past the end", lambda: df.iloc[3])
show("df.iloc[len(df)]", lambda: df.iloc[len(df)])
show("df.iloc[10], where 10 is a label", lambda: df.iloc[10])
show("df.loc[10]['a']", lambda: int(df.loc[10]['a']))
show("df.loc[3], where 3 is no label", lambda: df.loc[3])
show("df.iloc[-1]['a']", lambda: int(df.iloc[-1]['a']))
show("df.iloc[-4]", lambda: df.iloc[-4])
show("df.iloc[0, 1], a row and that column", lambda: df.iloc[0, 1])
show("df.iloc[:, 1], a second column that is not there", lambda: df.iloc[:, 1])
show("df['a'].iloc[3]", lambda: df['a'].iloc[3])
show("df.iloc[[0, 3]], a list", lambda: df.iloc[[0, 3]])
show("df.iloc[3:5].shape, a slice", lambda: df.iloc[3:5].shape)
show("df[df['a'] > 5].iloc[0], no row matches", lambda: df[df['a'] > 5].iloc[0])
show("df[df['a'] > 5].head(1).shape, no row matches", lambda: df[df['a'] > 5].head(1).shape)
show("df.iloc[3] = 9", lambda: df.iloc.__setitem__(3, 9))
show("df.iat[3, 0]", lambda: df.iat[3, 0])
