import json, re, subprocess, sys

on = 'Python ' + sys.version.split()[0]
def show(call, *args):
    r = subprocess.run([sys.executable, '-m', 'pip', 'install', '--dry-run', '--no-deps', '--ignore-installed', '--retries', '0', *(args or call.split()[2:])], capture_output=True, text=True)
    text = r.stdout + r.stderr
    if r.returncode == 0:
        result = text.strip().splitlines()[-1]
    else:
        errors = [l for l in text.splitlines() if l.startswith('ERROR: ')]
        result = errors[-1][7:] if errors else text.strip().splitlines()[-1]
        found = re.search(r'from versions: (.*)\)', text)
        if found:
            v = found[1].split(', ')
            result += '; from versions: ' + (v[0] if len(v) == 1 else f'{len(v)} of them, {v[0]} to {v[-1]}')
        if 'Ignored the following versions that require a different python' in text:
            result += '; says it ignored versions for another Python'
    print(json.dumps({'on': on, 'call': call, 'result': result}))

show('pip install numpy==2.5.5')
show('pip install numpy==1.21.6')
show('pip install numpy==99')
show('pip install nunpy')
show('pip install requests, with the index unreachable', '--index-url', 'http://localhost:9/simple', 'requests')
show('pip install --only-binary :all: numpy==1.26.4')
show('pip install --platform linux_armv6l --only-binary :all: --target t numpy')
