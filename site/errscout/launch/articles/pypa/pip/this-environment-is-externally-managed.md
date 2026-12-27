Make a virtual environment and install into that, not into the system Python. Build one with `python3 -m venv .venv`, then run `.venv/bin/pip install requests`, and run your script with `.venv/bin/python`. On Debian the `venv` module ships as a package of its own, `python3-venv`.

The system's own tools run on this Python, and its packages belong to `apt`. A file named `EXTERNALLY-MANAGED` sits there telling `pip` to keep out. `--break-system-packages` does what it says it risks. We ran it with `--user`, and `requests` went straight into `~/.local`, where every script of yours that uses the system Python can see it. Once you activate the environment, plain `pip` means the one in the environment, and it installs.

`pip uninstall` gets refused too. `pip download` and `pip install --target libs` still work, though, because they don't touch the system's packages.
