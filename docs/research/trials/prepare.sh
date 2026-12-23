#!/usr/bin/env bash
# Run from the repository root. Only the temporary directory receives dependencies.
set -euo pipefail
here="$PWD/docs/research/trials"
work=$(mktemp -d)
echo "Trial directory: $work" >&2
cp "$here/trials-lock.json" "$work/package-lock.json"
cp "$here"/*.mjs "$work/"
(
  cd "$work"
  node --input-type=commonjs <<'JS'
const { writeFileSync } = require("node:fs");
const root = require("./package-lock.json").packages[""];
writeFileSync("package.json", JSON.stringify({ ...root, private: true, type: "module" }));
JS
  npm ci --ignore-scripts --no-fund --no-audit
  fetch() {
    local repo=$1 commit=$2 expected=$3
    curl -fsSL --retry 2 "https://codeload.github.com/$repo/tar.gz/$commit" -o source.tgz
    node --input-type=commonjs - "$expected" <<'JS'
const digest = require("node:crypto").createHash("sha256")
  .update(require("node:fs").readFileSync("source.tgz")).digest("hex");
require("node:assert/strict").equal(digest, process.argv[2], "Upstream archive changed. Review before extracting.");
JS
    tar -xzf source.tgz
    rm source.tgz
  }
  fetch adamws/kle-serial2 e70fbaa1c633a7091d41269396db189daef38bd3 502c6fc6c08e3f5f17c5091b49f06d112752013be561ab27c898e57623329149
  fetch adamws/kle-ng 019d17fe5029018d9835197900b9ac2c6bfd651a 7a90feea8ae0574f14d4396fb8fb13f684e4cff3e36e039a503e7a320caa8e85
  fetch nickcoutsos/keymap-layout-tools 16182b20803893736ce9c5b856b9762cbc016435 9f1a452f73c3b28cddd0b6ad9d6272eecbe751b8c1c4f5e7e4a4341b634ff938
  node_modules/.bin/tsc -p kle-serial2-*/tsconfig.json
) >&2
printf '%s\n' "$work"
