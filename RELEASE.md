# 🚀 Release Pipeline Guide

A GitHub Actions workflow has been set up to automate building, scanning, packaging, and releasing npm packages in the `packages/` directory.

---

## 🔑 **Usage**

You can manually trigger the release workflow from the [GitHub Actions UI](https://github.com/xrplf/xrpl.js/actions/workflows/release.yml).

### **Before triggering a release**

One run releases every package whose version on the release branch is not on npm yet, so a release of several packages (for example a major release of all of them) is one run with one set of approvals.

**Stable release **
1. Create a release branch. A qualified branch name should start with "release-" or "release/", **case-insensitive**. e.g: `release/xrpl@4.3.8`, `release-xrpl-4.3.8`, `release/6.0.0`.
2. For each package to release, update the **`version`** field in `packages/<package_name>/package.json` to the intended release version, and add a `## x.y.z (YYYY-MM-DD)` heading under `## Unreleased` in its `HISTORY.md`. The GitHub release notes are built from that section.
   ```json
   {
     "name": "<package_name>",
     "version": "x.y.z"
   }
   ```
3. If another package depends on one you are releasing, set its range to the new version (for example `"ripple-binary-codec": "^3.0.0"`). The pipeline stops before any tests if a range does not include the version on the branch.
4. Run npm i to refresh package-lock.json and commit it.

**Beta release **
1. Create a release branch. There is no restriction for branch name.
2. Update the **`version`** field in `packages/<package_name>/package.json` to the intended beta release version, for each package to release.
   ```json
   {
     "name": "<package_name>",
     "version": "x.y.z-<beta|rc>.a"
   }
   ```
3. Set the ranges of dependent packages to the beta version (for example `"ripple-binary-codec": "^3.0.0-beta.0"`). npm does not match a beta against a range like `^3.0.0`.
4. Run `npm i` to refresh `package-lock.json` and commit it.

### **Extra step for `@xrplf/mpt-crypto`**

This package ships a prebuilt WASM module vendored from the
[`XRPLF/mpt-crypto`](https://github.com/XRPLF/mpt-crypto) GitHub release, pinned in
`packages/mpt-crypto/MPT_CRYPTO_VERSION`. Before releasing it, set that file to the
`XRPLF/mpt-crypto` release tag you want to ship (e.g. `1.0.4`) and commit it — the
release pipeline vendors the matching WASM from that pin automatically.

### **Major releases**

Release a major version from `main` only after its major branch (for example `xrpl-6.0.0`) has been merged into `main`. Release pending fixes from `main` first. See [Breaking changes](CONTRIBUTING.md#breaking-changes).

### **Triggering a Release**

1. Go to **GitHub → Actions → Release Pipeline → Run workflow** (must be triggered from `main`).

2. Triggering the workflow with following requied inputs:

   - **Stable release**
     - `release_branch_name`: e.g., `release/xrpl@4.3.8` or `release-xrpl-4.3.8`  (must start with `release-`/`release/`, **case-insensitive**).
     - `package_name`: optional. Leave it empty to release every package whose version on the release branch is not on npm yet, or list package folders, e.g. `ripple-binary-codec,xrpl`.
     - `npmjs_dist_tag`: `latest`.

  Example: `release_branch_name=release/xrpl@4.3.8`, `package_name=xrpl`, `npmjs_dist_tag=latest`.

   - **Beta release** (publishes as `<tag>-experimental`)
     - `release_branch_name`: e.g., `feature/xrpl-beta` (no naming restriction).
     - `package_name`: optional, as for a stable release.
     - `npmjs_dist_tag`: a non-`latest` tag like `beta` or `rc` (must match `[a-z][a-z0-9._-]{0,127}` and not start with `v` + digit or a digit).

  Example: `release_branch_name=feature/xrpl-beta`, `package_name=xrpl`, `npmjs_dist_tag=feature-a` (will be published as `feature-a-experimental`, `-experimental` will be automatically appended by the workflow).

   The first job prints the packages it will release, in publish order. Check that list before approving.

3. For stable release, after `Pre Release Pipeline` has been executed, update the PR automatically created by the release pipeline (release branch → main branch) from Draft to Ready for Review, and ensure all CI tests have passed.

### **Reviewing the release details and scan result**

The pipeline pauses at the "First approval (dev team)" step. A member of the dev team should review the release details and scan result, then approve or reject the release.

- **Stable release**: after the dev approval, the pipeline asks the infosec team for a review in `#ripplex-security` and pauses again before the final release step until a Sec reviewer approves (`official-release` GitHub Environment).
- **Beta release with a prerelease version**: the dev approval is the only gate. The infosec team is not notified, and the package is published right after the dev approval (`beta-release` GitHub Environment, which must have no required reviewers).

The infosec review is skipped only when both hold: `npmjs_dist_tag` is not `latest`, and the version is a prerelease (`x.y.z-<prerelease>`). A plain `x.y.z` version published under a non-`latest` tag, such as a backport to an older major, goes through the infosec review like a stable release.


---

## 🔨 **How the Pipeline Works**

### 1. **Plan the Release**
- Validate inputs.
- Selects the packages whose version on the release branch is not on npm yet (or the ones listed in `package_name`), using `.github/scripts/release-plan.mjs` from `main`.
- Orders them so that each package is published after the packages it depends on, read from each `package.json`.
- Stops before any tests if a version is not above the highest stable version on npm (with `npmjs_dist_tag=latest` only; a backport under another tag can be lower), a dependency range does not include the version on the branch, or a package needs one that is neither on npm nor in the run.

---

### 2. **Run Tests**
- Triggers the `faucet_test.yml` and `nodejs.yml` workflows to run unit, integration, and faucet tests against the specified Git ref. Integration and taucet tests are skipped for beta release.
- Ensures the code at the given Git ref passes required tests.

---

### 3. **Pre-Release Steps**
- Builds the npm package.
- Generates a CycloneDX SBOM (Software Bill of Materials).
- Runs a vulnerability scan with Trivy.
- Uploads the SBOM to OWASP Dependency-Track for tracking vulnerabilities, once per run, labelled with the release branch name.
- Packs each package and uploads the tarballs as one artifact.
- Posts failure notifications to Slack..
- Create a Github issue for detected vulnerabilities.
- Automatically raise a PR from relase branch to main branch for stable release

---

### 4. **Review Stage**
- Generate a summary of:
  - Packages and versions, in publish order
  - Vulnerability scan artifacts
- Requires the approvers to manually review security reports on the Actions page.

---

### 5. **Release Stage**
- Requires manual approval from the infosec team (set up through the `official-release` **GitHub Environment**), except for a beta release with a prerelease version, which runs in the `beta-release` environment with no further approval.
- Downloads the built package tarballs.
- For each package, in order: publishes it to the public npm registry, creates the `<package_name>@<version>` tag, and creates its GitHub Release. In a stable run, the last package (xrpl, when it is in the run) is marked "Latest"; a beta run marks none.
- Posts success or failure notifications to Slack.

---

## 📁 **Tag Format**

The GitHub release and git tag are named like this:

```text
<package_name>@<version>
```

Example:
```
xrpl@2.3.1
```


## ⚠️ **Important Notes**

- The release workflow does not overwrite existing tags. If the same version tag already exists, the workflow will fail.

- If a run fails partway through the release stage, start a new run with the same inputs (re-running the failed job is not allowed). It skips the packages that are already on npm and releases the rest. If a package was published but its tag or GitHub release was not created, create them by hand.

- Vulnerability scanning does not block the release, but it is the approvers' responsibility to review the scan results in the Review stage.

- For stable release, after `Pre Release Pipeline` has been executed, update the PR automatically created by the release pipeline (release branch → main branch) from Draft to Ready for Review, and ensure all CI tests have passed.
