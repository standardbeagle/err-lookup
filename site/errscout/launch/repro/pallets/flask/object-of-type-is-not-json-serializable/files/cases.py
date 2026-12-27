import dataclasses, datetime, decimal, enum, json, pathlib, uuid
import numpy as np
from flask import Flask, jsonify
from importlib.metadata import version

app = Flask(__name__)

@dataclasses.dataclass
class Point:
    x: int
    y: int

class User:
    name = 'Ada'

class Color(enum.Enum):
    RED = 'red'

values = {
    "datetime.datetime(2026, 1, 2)": datetime.datetime(2026, 1, 2),
    "datetime.date(2026, 1, 2)": datetime.date(2026, 1, 2),
    "datetime.time(9, 30)": datetime.time(9, 30),
    "datetime.timedelta(1)": datetime.timedelta(1),
    "decimal.Decimal('1.10')": decimal.Decimal('1.10'),
    "uuid.UUID(int=1)": uuid.UUID(int=1),
    "Point(1, 2), a dataclass": Point(1, 2),
    "User(), a plain class": User(),
    "{1, 2}, a set": {1, 2},
    "b'abc'": b'abc',
    "Color.RED, an Enum member": Color.RED,
    "pathlib.PurePosixPath('/tmp')": pathlib.PurePosixPath('/tmp'),
    "{'a': 1}.keys()": {'a': 1}.keys(),
    "np.int64(3)": np.int64(3),
    "np.float64(1.5)": np.float64(1.5),
    "np.float32(1.5)": np.float32(1.5),
    "np.bool_(True)": np.bool_(True),
    "np.array([1, 2])": np.array([1, 2]),
}
with app.app_context():
    for call, v in values.items():
        for on, dump in ('Flask ' + version('flask'), lambda v: jsonify(v).get_data(as_text=True).strip()), ("Python's json", json.dumps):
            try:
                result = dump(v)
            except TypeError as e:
                result = f'TypeError: {e}'
            print(json.dumps({'on': on, 'call': call, 'result': result}))

# One rule for the whole app, instead of a conversion at every call.
from flask.json.provider import DefaultJSONProvider

def convert(v):
    if isinstance(v, (np.ndarray, np.generic)):
        return v.tolist()
    return DefaultJSONProvider.default(v)

class Provider(DefaultJSONProvider):
    default = staticmethod(convert)

app.json = Provider(app)
with app.app_context():
    call = 'np.array([1, 2]), with a default function that calls tolist()'
    print(json.dumps({'on': 'Flask ' + version('flask'), 'call': call, 'result': jsonify(np.array([1, 2])).get_data(as_text=True).strip()}))
    print(json.dumps({'on': "Python's json", 'call': call, 'result': json.dumps(np.array([1, 2]), default=convert)}))
