#!/usr/bin/env bash
set -euo pipefail
mode=${1:?Use signed or unsigned}
[[ "$mode" == signed || "$mode" == unsigned ]]
version=$(node -p 'require("./package.json").version')
tag="v$version"
[[ "$tag" == "$TAG" ]]
# Never replace a published release, an earlier draft, or its attachments.
if gh release view "$tag" --repo "$GITHUB_REPOSITORY" >/dev/null 2>&1;then
 echo "Release $tag already exists. Leaving all original assets untouched."
 exit 0
fi
name="Vynk-$version"
args=()
if [[ "$mode" == unsigned ]]; then
 name="$name-unsigned"
 args+=(--draft --prerelease)
fi
if [[ "$GITHUB_REF_TYPE" == tag ]];then
 args+=(--verify-tag)
else
 args+=(--target "$GITHUB_SHA")
fi
(cd artifacts;sha256sum -c SHA256SUMS)
gh release create "$tag" --repo "$GITHUB_REPOSITORY" "${args[@]}" --title "$name" \
  --notes-file "artifacts/$name.md" "artifacts/$name.apk" "artifacts/$name.zip" \
  "artifacts/$name.md" artifacts/SHA256SUMS
