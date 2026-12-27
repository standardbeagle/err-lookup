FIX TERMS: from versions; Requires-Python

THE FIX IN WORDS:
Read the lines above the error. If it says "from versions: none", check the spelling and your connection. If it says it ignored versions that require a different Python version, ask for a version made for your Python, or use an older Python for this project. Otherwise pick a version from the list.

CAUSE:
cause: pip drops every file that doesn't fit your Python or your machine, and then looks for your version in what is left. numpy 1.21.6 says Requires-Python >=3.7,<3.11, and we ran Python 3.14
so the version exists on PyPI and pip still says there is none

STORIES:
- a misspelled name, nunpy, and an index that can't be reached both end in from versions: none
- an index that can't be reached gives the same last line. the connection warnings are further up
- --only-binary :all: with numpy 1.26.4 fails, because there is no ready-made file for Python 3.14
- numpy for --platform linux_armv6l with only ready-made files: from versions: none, although the name is right
- numpy==99 gives the same error with the full list of versions
