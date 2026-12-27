python3 -m venv .venv
.venv/bin/pip install -q requests
.venv/bin/python -c 'import requests; print("requests", requests.__version__, "in .venv")'
