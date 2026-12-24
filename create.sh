#!/bin/bash
set -e

# Increment the task patch version and synchronize the extension and npm manifests.
newversion=$(node - <<'NODE'
const fs = require('node:fs');
const taskPath = 'publishhtmlreport/task.json';
const task = JSON.parse(fs.readFileSync(taskPath, 'utf8'));
task.version.Patch++;
fs.writeFileSync(taskPath, JSON.stringify(task, null, 4) + '\n');
const version = `${task.version.Major}.${task.version.Minor}.${task.version.Patch}`;
const manifestPath = 'vss-extension.json';
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 4) + '\n');
console.log(version);
NODE
)
npm version "$newversion" --no-git-tag-version
npm --prefix publishhtmlreport version "$newversion" --no-git-tag-version

./bootstrap.sh
npm run build

npx --no-install tfx extension publish --vsix "$AZDO_PUBLISHER_ID.$AZDO_EXTENSION_ID-$newversion.vsix" --share-with "$AZDO_ORGANIZATION" --token "$AZDO_TOKEN"
echo "Done >>>>> Published $AZDO_PUBLISHER_ID.$AZDO_EXTENSION_ID-$newversion.vsix"
