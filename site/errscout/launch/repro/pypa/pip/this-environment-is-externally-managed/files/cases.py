import json, os, shutil, subprocess

def out(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    return r.returncode, (r.stdout if r.returncode == 0 else r.stdout + r.stderr).strip().splitlines()

on = ' '.join(out('pip --version')[1][0].split()[:2]) + ' on Debian ' + open('/etc/debian_version').read().strip()
def show(call, cmd=None):
    code, lines = out(cmd or call)
    if code:
        result = next((l for l in lines if 'rror' in l), lines[-1] if lines else f'exit {code}')
    else:
        result = 'works: ' + (lines[-1] if lines else 'prints nothing')
    print(json.dumps({'on': on, 'call': call, 'result': result.replace(os.getcwd(), '~')}))

show('pip install requests')
show('pip install --user requests')
show('python3 -m pip install requests')
show('pip uninstall requests')
show('pip install --target libs requests')
show('pip download requests')
show('pip list', "pip list | wc -l | xargs echo lines printed:")
shutil.rmtree('v', ignore_errors=True)
show('python3 -m venv v')
show('v/bin/pip install requests', 'v/bin/pip install -q requests && v/bin/python -c "import requests; print(requests.__version__)"')
show('python3 -c "import requests", outside the venv', 'python3 -c "import requests"')
show('. v/bin/activate, then pip install cowsay', '. v/bin/activate && pip install -q cowsay && command -v pip')
show('pip install --user --break-system-packages requests', 'pip install -q --user --break-system-packages requests && python3 -c "import requests; print(requests.__file__)"')
