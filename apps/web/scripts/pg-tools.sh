#!/bin/sh
# Vercel's build step: puts pg_dump and pg_restore, with the libraries they need, in .pg,
# which next.config.ts ships with the functions that use them. Any failure stops the deploy.
set -eu
dnf install -y -q postgresql18
rm -rf .pg
mkdir -p .pg/bin .pg/lib
for tool in pg_dump pg_restore; do
  cp "$(readlink -f "$(command -v $tool)")" ".pg/bin/$tool"
  # Everything but the C library, which must be the function's own.
  ldd ".pg/bin/$tool" | awk '$2 == "=>" { print $3 }' | grep -vE '/(libc|libm|libdl|librt|libpthread|libresolv)\.so' | xargs -I{} cp -Lf {} .pg/lib/
done
LD_LIBRARY_PATH="$PWD/.pg/lib" .pg/bin/pg_dump --version
LD_LIBRARY_PATH="$PWD/.pg/lib" .pg/bin/pg_restore --version
