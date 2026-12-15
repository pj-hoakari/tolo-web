#!/bin/sh
set -eu

cd /app

stamp_file=node_modules/.docker-dev-install-stamp
stamp="$(sha256sum package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc | sha256sum | cut -d' ' -f1)"

if [ ! -f "$stamp_file" ] || [ "$(cat "$stamp_file")" != "$stamp" ]; then
  tmp_npmrc=/tmp/npmrc
  cleanup() { rm -f "$tmp_npmrc"; }
  trap cleanup 0

  if [ -r /run/secrets/npm_token ]; then
    printf '//npm.pkg.github.com/:_authToken=%s\n' "$(cat /run/secrets/npm_token)" > "$tmp_npmrc"
    NPM_CONFIG_USERCONFIG="$tmp_npmrc" pnpm install --frozen-lockfile
    cleanup
  else
    pnpm install --frozen-lockfile
  fi

  printf '%s\n' "$stamp" > "$stamp_file"
fi

exec "$@"
