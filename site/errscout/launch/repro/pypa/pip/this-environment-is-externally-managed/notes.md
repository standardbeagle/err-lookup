FIX TERMS: python3 -m venv .venv; .venv/bin/pip

THE FIX IN WORDS:
Make a virtual environment and install into that: python3 -m venv .venv, then .venv/bin/pip install requests. Run your script with .venv/bin/python. On Debian the venv module is a package of its own, python3-venv.

CAUSE:
cause: the system's own tools use this Python, and its packages belong to apt. a file named EXTERNALLY-MANAGED tells pip to keep out
--break-system-packages does what it says it risks. we ran it with --user and requests went into ~/.local, where every script of yours that uses the system Python sees it

STORIES:
- --user doesn't get around it, same error. neither does python3 -m pip
- pip uninstall is refused too
- pip download and pip install --target libs still work, they don't touch the system's packages
- after the install into .venv, plain python3 still says No module named 'requests'. the package is only there for .venv/bin/python
- with the environment activated, plain pip means the one in the environment, and it installs
