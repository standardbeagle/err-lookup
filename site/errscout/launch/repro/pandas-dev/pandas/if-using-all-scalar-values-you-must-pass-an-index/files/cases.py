import json
import warnings
import numpy as np
import pandas as pd

warnings.simplefilter('ignore')
on = 'pandas ' + pd.__version__
def brief(v):
    if isinstance(v, pd.DataFrame):
        return f"index {list(v.index)}, rows {v.to_dict('records')}"
    if isinstance(v, pd.Series):
        return f'a Series, {v.to_dict()}'
    return repr(v)
def show(call, run):
    try:
        result = 'no error: ' + brief(run())
    except Exception as e:
        result = f'{type(e).__name__}: {e}'
    print(json.dumps({'on': on, 'call': call, 'result': result}))


import io
show("pd.DataFrame({'a': 1, 'b': 2})", lambda: pd.DataFrame({'a': 1, 'b': 2}))
show("pd.DataFrame({'a': 1, 'b': 2}, index=[0])", lambda: pd.DataFrame({'a': 1, 'b': 2}, index=[0]))
show("pd.DataFrame({'a': 1, 'b': 2}, index=[0, 1, 2])", lambda: pd.DataFrame({'a': 1, 'b': 2}, index=[0, 1, 2]))
show("pd.DataFrame([{'a': 1, 'b': 2}])", lambda: pd.DataFrame([{'a': 1, 'b': 2}]))
show("pd.DataFrame({'a': [1], 'b': 2})", lambda: pd.DataFrame({'a': [1], 'b': 2}))
show("pd.DataFrame({'a': [1, 2], 'b': 3})", lambda: pd.DataFrame({'a': [1, 2], 'b': 3}))
show("pd.DataFrame({'a': [], 'b': 3})", lambda: pd.DataFrame({'a': [], 'b': 3}))
show("pd.DataFrame({'a': np.array(1)})", lambda: pd.DataFrame({'a': np.array(1)}))
show("pd.DataFrame({'a': 'text'})", lambda: pd.DataFrame({'a': 'text'}))
show("pd.DataFrame({'a': {'x': 1}, 'b': 2})", lambda: pd.DataFrame({'a': {'x': 1}, 'b': 2}))
show("pd.Series({'a': 1, 'b': 2})", lambda: pd.Series({'a': 1, 'b': 2}))
show("pd.Series({'a': 1, 'b': 2}).to_frame().T", lambda: pd.Series({'a': 1, 'b': 2}).to_frame().T)
show("pd.DataFrame.from_dict({'a': 1, 'b': 2}, orient='index')", lambda: pd.DataFrame.from_dict({'a': 1, 'b': 2}, orient='index'))
show("pd.DataFrame({'a': 1, 'b': 2}.items(), columns=['key', 'value'])", lambda: pd.DataFrame({'a': 1, 'b': 2}.items(), columns=['key', 'value']))
show("""pd.read_json(io.StringIO('{"a": 1, "b": 2}'))""", lambda: pd.read_json(io.StringIO('{"a": 1, "b": 2}')))
show("""pd.read_json(io.StringIO('{"a": 1, "b": 2}'), typ='series')""", lambda: pd.read_json(io.StringIO('{"a": 1, "b": 2}'), typ='series'))
show("""pd.DataFrame([json.loads('{"a": 1, "b": 2}')])""", lambda: pd.DataFrame([json.loads('{"a": 1, "b": 2}')]))
show("pd.json_normalize({'a': 1, 'b': {'c': 2}})", lambda: pd.json_normalize({'a': 1, 'b': {'c': 2}}))
show("dtypes of pd.DataFrame([{'a': 1, 'b': 'x'}])", lambda: [str(t) for t in pd.DataFrame([{'a': 1, 'b': 'x'}]).dtypes])
show("dtypes of pd.Series({'a': 1, 'b': 'x'}).to_frame().T", lambda: [str(t) for t in pd.Series({'a': 1, 'b': 'x'}).to_frame().T.dtypes])
