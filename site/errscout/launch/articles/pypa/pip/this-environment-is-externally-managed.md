Make a virtual environment and install into that, not into the system Python. Build one with `python3 -m venv .venv`, then run `.venv/bin/pip install requests`, and run your script with `.venv/bin/python`. On Debian the `venv` module ships as a package of its own, `python3-venv`. For a command-line tool, pip's own message suggests `pipx install`, which makes the environment for you.

The system's own tools run on this Python, and its packages belong to `apt`. A file named `EXTERNALLY-MANAGED` sits there telling `pip` to keep out. `--break-system-packages` switches the check off. We ran it with `--user`, and `requests` went into `~/.local`, where your other scripts on the system Python can pick it up too. Once you activate the environment, plain `pip` means the one in the environment, and it installs.

`pip uninstall` gets refused too. `pip download` and `pip install --target libs` still work, though, because they don't touch the system's packages.
