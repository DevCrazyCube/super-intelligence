#!/bin/sh
# Builds the app and packs it as build/si-<version>.tar.gz, the source the PKGBUILD installs.
set -eu
cd "$(dirname "$0")/.."
python3 scripts/build.py app
ver=$(python3 -I -c 'import json;print(json.load(open("app/package.json"))["version"])')
mkdir -p build
tar --exclude='*.map' --exclude='__pycache__' --transform "s,^,si-$ver/," -czf "build/si-$ver.tar.gz" app packaging LICENSE
echo "build/si-$ver.tar.gz"
