#!/bin/sh
set -e

# Run DB migrations
pnpm run db:migrate:deploy

# Start the app
exec node dist/index.js
