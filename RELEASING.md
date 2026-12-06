# Releasing dsh-memory-workbench on GitHub

The GitHub release uses a prebuilt plugin tarball. The source archive contains the files for a new repository, including `lib/` for DSH's Git-based installation.

1. In a clean workspace, run `npm ci`, `npm run build`, `npm run smoke`, and `npm run verify:pack`.
2. Commit the source with the compiled `lib/` and tag the version from `package.json`, for example `v0.8.0`.
3. Create a GitHub Release for that tag and attach the matching `.tgz` and `SHA256SUMS.txt`. Use the matching section of [CHANGELOG.md](CHANGELOG.md) for the release notes.

Recreate the tarball with `npm pack`. Users install the attached archive with `dsh plugin --profile desktop add ./songwwwwwwwww-dsh-memory-workbench-0.8.0.tgz`. To offer marketplace installation, set `GIT_URL` to the public repository URL, run `node scripts/make-index.mjs` on the published release commit, and host the resulting `index.json`.
