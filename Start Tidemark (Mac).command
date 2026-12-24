#!/bin/bash
cd "$(dirname "$0")" || exit 1
PY=""
for p in python3 /opt/homebrew/bin/python3 /usr/local/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3; do
  if "$p" -c 'import sys; sys.exit(sys.version_info < (3, 10))' >/dev/null 2>&1; then PY="$p"; break; fi
done
if [ -z "$PY" ]; then
  echo "Python 3.10 or newer is missing. It is free and Tidemark runs on it."
  echo
  echo "  1. The download page opens now."
  echo "  2. Install it."
  echo "  3. Start this file again."
  open https://www.python.org/downloads/ 2>/dev/null
else
  "$PY" start.py && exit 0
fi
echo
read -r -p "Press Enter to close. "
