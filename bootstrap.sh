#!/bin/bash
set -e

# Download the JMeter report template assets used by the extension.
VERSION='5.3'
URL="https://archive.apache.org/dist/jmeter/binaries/apache-jmeter-${VERSION}.tgz"
template_dir=$(mktemp -d)
trap 'rm -rf "$template_dir"' EXIT

curl -fsSL "$URL" -o "$template_dir/jmeter.tgz"
tar -xzf "$template_dir/jmeter.tgz" -C "$template_dir" "apache-jmeter-${VERSION}/bin/report-template"
report_template="$template_dir/apache-jmeter-${VERSION}/bin/report-template"

cp -R "$report_template/sbadmin2-1.0.7" .
mkdir -p content
cp -R "$report_template/content/css" content/
cp "$report_template/content/js/jquery.tablesorter.min.js" .

# Remove SVG fonts that Azure DevOps does not support.
find sbadmin2-1.0.7/bower_components/bootstrap/dist/fonts \
    sbadmin2-1.0.7/bower_components/font-awesome/fonts -name '*.svg' -delete

# Install reproducible dependencies from the lockfiles.
npm ci
npm --prefix publishhtmlreport ci
