#!/bin/sh
set -eu
cd "$(dirname "$0")"
npm run build
# Only send the static build, never the source tree or .env.local.
mkdir -p .publish/pellicule-xavier
cp -R dist/. .publish/pellicule-xavier/
cd .publish/pellicule-xavier
npx --yes vercel@latest --prod
