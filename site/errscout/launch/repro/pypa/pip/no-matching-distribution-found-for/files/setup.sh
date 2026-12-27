# Saves PyPI's list of numpy files, and one wheel, for use without a network.
mkdir -p simple/numpy .config/pip
python -c "import urllib.request; open('simple/numpy/index.html', 'wb').write(urllib.request.urlopen('https://pypi.org/simple/numpy/').read())"
pip download -q --no-deps -d wheels numpy==2.5.5
printf '[global]\nindex-url = http://localhost:8000/simple\nfind-links = %s/wheels\ndisable-pip-version-check = true\n' "$PWD" > .config/pip/pip.conf
python -m venv .venv
