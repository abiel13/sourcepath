# Sourcepath 0.1.0 RC3

RC3 upgrades the inspector to Next.js 16.5.3 with explicit Webpack builds and
the matching ESLint configuration. The target adapter continues to require
an explicit Webpack development script. The CLI accepts the 16.2.6 and
16.5.3 targets within the scope in the verification report.

The Python lock upgrades FastAPI, Starlette and pytest to address the
advisories found in RC2. Strict type checking now covers the handwritten
retrieval modules. Ranking and embedding algorithms remain in place.

Sourcepath includes an MIT license and third-party notices. The local archive
remains private in npm metadata. Model weights, caches, recordings, credentials
and application databases are excluded.

## Local installation

Run `node scripts/pack-release.mjs` from the checkout. Install the resulting
`docs/release/sourcepath-local-0.1.0-rc.3.tgz` in a supported project.

```powershell
npm install --save-dev C:/path/to/sourcepath-local-0.1.0-rc.3.tgz
npx --no-install sourcepath doctor
npx --no-install sourcepath setup
npx --no-install sourcepath run
```

Open `http://127.0.0.1:3100` and connect the target at port 3000. Stop the
launcher with Ctrl+C. Run `npx --no-install sourcepath remove` before
uninstalling. Existing Next.js configs require the documented adapter opt-in.
The [verification report](rc3-verification.md) records the tested scope.

## Publication checklist

Review the archive and repository file list, dependency notices, security
results and platform evidence. Choose the public repository URL and add it as
the root package's `repository` field when available. The packer copies that
field into the candidate. Run all checks again after any changes.
The npm name was unregistered at the time of the RC3 lookup and can be
claimed by anyone.

After explicit release approval, prepare a separate publishable archive.
The workspace root stays private. From the checkout, run the following in
PowerShell to unpack the candidate into a new temporary directory.

```powershell
$releaseDir = Join-Path $env:TEMP ("sourcepath-publish-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $releaseDir
tar -xzf docs/release/sourcepath-local-0.1.0-rc.3.tgz -C $releaseDir
Push-Location (Join-Path $releaseDir package)
npm pkg set private=false --json
npm pack --dry-run
npm pack --ignore-scripts --pack-destination $releaseDir
Pop-Location
```

Inspect and install the new archive into a clean fixture, then rerun the
installation audit and smoke tests. Use `npm login` and `npm whoami` to verify
the intended publisher. From the release directory, after approval, run
`npm publish ./sourcepath-local-0.1.0-rc.3.tgz --tag next --access public`.
Verify with `npm view sourcepath-local dist-tags`. Publishing a name and
version is irreversible. Use `--tag alpha` instead for the alpha label.

Review `git status --short` and stage only reviewed source, documentation and
lockfiles. Exclude local caches, environment files, private recordings and
archives. Create the release commit and tag after review. Push and change
repository visibility only after owner approval. Enable branch protection
with the Check job and required reviews.

After selecting the public repository URL, update the root `repository` field,
repack and repeat the checks. For the reviewed release commit, use the commands
below with the explicit paths and branch you approved. The placeholders must be
replaced before running them.

```powershell
git status --short
git diff --check
git add -- <reviewed-paths>
git diff --cached --stat
git commit -m "chore(release): prepare 0.1.0-rc.3"
git tag -a v0.1.0-rc.3 -m "Sourcepath 0.1.0-rc.3"
git push -u origin <reviewed-branch>
git push origin v0.1.0-rc.3
```

In the repository host, review the entire public history and files, enable
private vulnerability reporting, and configure the Check job and required
reviews. Change visibility in Settings → General → Danger Zone only after
approval. Verify the Check workflow on a pull request before announcing the
alpha. The commands in this checklist have not been executed by the RC3 pass.
