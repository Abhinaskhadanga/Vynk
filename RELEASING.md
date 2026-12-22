# Publishing Vynk

The first GitHub release uses the original signed 5.20.0 APK and its matching project ZIP. Verify both from the folder containing the downloads with `sha256sum -c Vynk/docs/releases/v5.20.0.sha256`. The workflow and release scripts belong to the GitHub source commit. They were added after the original 5.20.0 ZIP was produced.

## Build and verification

Use Node 24, Python 3, JDK 21, Android SDK platform 35 and Build Tools 35.0.0. Set ANDROID_HOME to the SDK. For a local 5.20.0 web build, copy the verified original APK into release/Vynk-5.20.0.apk first. The repository excludes binary downloads. Set ESBUILD to the esbuild 0.25.11 executable to minify the web shell.

```bash
mkdir -p release
cp ../Vynk-5.20.0.apk release/
bash scripts/release-lint.sh
npm test
VYNK_UNSIGNED=1 bash android/build.sh
bash scripts/release-package.sh unsigned
```

The test package is unsigned and cannot update an installed copy. The scripted check uses an isolated temporary web build so it cannot substitute a test APK for the Stable release. The signed path verifies the pinned certificate in android/signer.sha256 and includes the deployable web build in the ZIP. The hosting configuration is a sanitized template. This workflow does not publish the website or change its database.

## GitHub Actions

1. This repository is public. Keep signing keys and service credentials outside Git. Restrict pushes to main and release tags to trusted maintainers. Permit the release workflow to write repository contents.
2. To enable Stable signing, use GitHub Actions repository secrets VYNK_KEYSTORE_BASE64 and VYNK_KEYSTORE_PASSWORD. Use only the original Stable PKCS12 key with alias connectchat and the matching password. Do not generate a replacement key for existing users. Never put credentials in the repository, terminal arguments, release notes or chat. If both secrets are missing the workflow creates an unsigned draft prerelease. A partial configuration fails.
3. For a new release, update package.json, Android versionName and increasing versionCode, client version strings, web and redirect download routes, and the version-specific checks. Keep redirects for past APKs. Set android/previous-version to the last signed Stable version available in Releases. Add docs/releases/vX.Y.Z.md with the new results. Update the pinned local APK digest in scripts/embed.mjs when staging a new Stable APK locally. The automation supplies a digest for its verified build in a temporary copy.
4. Review, commit and push the changes. Push an annotated tag matching package.json, for example `git tag -a v5.20.1 -m "Vynk 5.20.1"` followed by `git push origin v5.20.1`. Alternatively run the Vynk release workflow manually from main. It targets the selected commit. Only dispatch for a version without an existing release.
5. Check the workflow log and SHA256SUMS. Signed builds publish automatically. Unsigned builds stay in draft. The workflow leaves any pre-existing release or draft untouched, including the original 5.20.0 assets. If replacing an unsigned draft with a signed build, review that draft manually first. Never move a published tag or reuse a released version for a different APK.

## Device checks

See PERFORMANCE.md for the synthetic measurements, known regressions and outstanding tests on two real Android phones.
