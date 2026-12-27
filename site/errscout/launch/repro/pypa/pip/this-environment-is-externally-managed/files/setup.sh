# Puts requests and cowsay in wheels/ and makes pip look there and nowhere else.
pip download -q -d wheels requests cowsay setuptools
mkdir -p .config/pip
printf '[global]\nno-index = true\nfind-links = %s/wheels\ndisable-pip-version-check = true\n' "$PWD" > .config/pip/pip.conf
