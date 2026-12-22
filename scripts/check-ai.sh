#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CHROMIUM_PATH:?Set the Chromium executable path}"
export GEN_TEST="$(mktemp -d)"
trap 'rm -rf "$GEN_TEST"' EXIT
curl -fsSL --retry 2 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan.onnx' -o "$GEN_TEST/migan.onnx"
for name in ort.wasm.min.js ort-wasm-simd-threaded.wasm ort-wasm-simd-threaded.mjs;do
 curl -fsSL --retry 2 "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/$name" -o "$GEN_TEST/$name"
done
# The editor checks model and runtime digests before executing them.
node scripts/check-layout.cjs
