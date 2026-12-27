import numpy as np
from flask import Flask, jsonify

app = Flask(__name__)
with app.app_context():
    print(jsonify(total=np.int64(3), scores=np.array([1.5, 2.0])).get_data(as_text=True))
