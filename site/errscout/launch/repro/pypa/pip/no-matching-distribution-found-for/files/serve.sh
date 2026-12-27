# Runs a script in a virtual environment while the saved list is served.
. .venv/bin/activate
python -m http.server 8000 >/dev/null 2>&1 & server=$!
sleep 1
case $1 in *.py) python "$1" ;; *) sh "$1" ;; esac
code=$?
kill $server
exit $code
