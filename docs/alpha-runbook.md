# Alpha approval and release runbook

Proposed identity is https://github.com/abiel13/sourcepath, authenticated as abiel13. The repository lookup returned 404 for the available connection. Confirm the destination before creating it. The proposed npm name is sourcepath-local, version 0.1.0-alpha.1, with the alpha tag. The registry returned E404 for sourcepath-local and sourcepath during the check.

Review docs/alpha-commit-files.txt before staging. The initial Git commit contains an author email and three historical screenshots. Confirm public disclosure with the owner. The history includes a generic Windows path placeholder. No history changes have been applied.

Rebuild into a separate directory if you change the repository URL or archive contents. Recheck the archive checksum and rerun the independent install after rebuilding. The existing private RC3 archive stays in `docs/release`.

```powershell
$env:SOURCEPATH_PACK_ALPHA = '1'
$env:SOURCEPATH_RELEASE_REPOSITORY = 'https://github.com/abiel13/sourcepath'
node scripts/pack-release.mjs .cache/alpha-reviewed
Remove-Item Env:SOURCEPATH_PACK_ALPHA, Env:SOURCEPATH_RELEASE_REPOSITORY
Get-FileHash .cache/alpha-reviewed/sourcepath-local-0.1.0-alpha.1.tgz -Algorithm SHA256
pwsh -NoProfile -File scripts/verify-rc3-install.ps1 -Archive .cache/alpha-reviewed/sourcepath-local-0.1.0-alpha.1.tgz -EvidenceDirectory .cache/alpha-reviewed/final-evidence
```

## After approval

Install GitHub CLI and authenticate it. If the owner approves a separate clean public snapshot, copy the explicit manifest into a new directory outside the existing Git checkout. Keep the existing repository and private Git bundle local. Confirm the GitHub no-reply address in account settings before creating the first snapshot commit.

```powershell
$checkout = (Get-Location).Path
$snapshot = Join-Path $env:TEMP ('sourcepath-public-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $snapshot
foreach ($relative in Get-Content docs/alpha-snapshot-files.txt) {
  $destination = Join-Path $snapshot $relative
  New-Item -ItemType Directory -Force -Path (Split-Path $destination) | Out-Null
  Copy-Item -LiteralPath (Join-Path $checkout $relative) -Destination $destination
}
Push-Location $snapshot
git init -b release/alpha.1
git config user.name abiel13
git config user.email '97836551+abiel13@users.noreply.github.com'
git add --pathspec-from-file=docs/alpha-snapshot-files.txt
git diff --cached --check
git diff --cached --stat
git commit -m "chore(release): prepare public alpha"
gh auth login
gh repo create abiel13/sourcepath --private --source=. --remote=origin
git push -u origin release/alpha.1
Pop-Location
```

If the destination already exists, pause to confirm its history and visibility with the owner before changing it.
For a new repository, set the reviewed release branch as its default branch. For an existing repository, open a PR into its default branch. If the workflow is already present on the default branch, it can also be dispatched directly.

```powershell
gh workflow run check.yml --ref release/alpha.1
gh run list --workflow check.yml --branch release/alpha.1
```

Wait for the Check job and required review. Enable private security reporting and configure required reviews and the Check job under branch protection. Change visibility only after owner approval.

```powershell
gh repo edit abiel13/sourcepath --visibility public --accept-visibility-change-consequences
npm whoami
npm publish ./.cache/alpha-reviewed/sourcepath-local-0.1.0-alpha.1.tgz --tag alpha --access public
npm view sourcepath-local@alpha version dist.integrity
```

Create the GitHub release from the reviewed commit. Attach the reviewed full demo and teaser only after media approval.

```powershell
gh release create v0.1.0-alpha.1 --repo abiel13/sourcepath --target release/alpha.1 --prerelease --title "Sourcepath 0.1.0-alpha.1" --notes-file docs/alpha-release.md
gh release upload v0.1.0-alpha.1 docs/demo-recording/release-candidate-demo.mp4 docs/demo-recording/release-candidate-teaser.mp4 --repo abiel13/sourcepath
```

In a fresh supported Next.js Webpack fixture, verify the registry installation.

```powershell
npm install --save-dev sourcepath-local@alpha
npx --no-install sourcepath doctor
npx --no-install sourcepath setup
npx --no-install sourcepath run
```

Exercise a real interaction and retrieval, stop the launcher, and run sourcepath remove using npx --no-install. Audit the installed full and production trees with npm audit and npm audit --omit=dev.
