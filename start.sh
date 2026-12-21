#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
exec "${SITEWATCH_PYTHON:-python3}" server.py "$@"
