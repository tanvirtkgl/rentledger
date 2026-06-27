#!/usr/bin/env bash
set -e
echo "Building RentLedger offline Linux package..."
npm install
npm run dist:linux
echo "Done. Check the release folder."
