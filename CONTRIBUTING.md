# Contributing

### High Level Process to Contribute Code

- You should open a PR against `main` and ensure that all CI passes. Breaking changes go to a separate branch instead; see [Breaking changes](#breaking-changes).
- Your changes should have [unit](#unit-tests) and/or [integration tests](#integration-tests).
- Your changes should [pass the linter](#run-the-linter).
- You should get a full code review from one of the maintainers, plus a second one if the PR is labeled `needs-second-reviewer`. The AI reviewer must also pass. See [Code review](#code-review).
- Then you can merge your changes. (Which will then be included in the next release)

### Breaking changes

Keep `main` releasable as a minor or patch version. Don't merge a breaking change into `main`, in any package.

- Open breaking-change PRs against the next major's branch, for example `xrpl-6.0.0`. Create it from `main` if it doesn't exist yet. One branch can carry majors for several packages.
- Rebase the branch onto `main` to keep it current.
- When the major is ready, release any pending fixes from `main` first. Then rebase the major branch onto `main` and open a PR into `main`. Don't squash-merge it or use **Rebase and merge**, which rewrites every commit. Once the PR is approved and CI passes, a maintainer fast-forwards `main` to the PR's head commit (`git push origin <head-sha>:main`), so `main` gets every commit with its SHA and signature.
- Release the major from `main`. Release each package before the packages that depend on it.

## Set up your dev environment

### Requirements

We use Node v22 for development - that is the version that our linters require.
You must also use `npm` v7. You can check your `npm` version with:

```bash
npm -v
```

If your `npm` version is too old, use this command to update it:

```bash
npm -g i npm@7
```

### Set up

1. Clone the repository
2. `cd` into the repository
3. Install dependencies with `npm install`

### Build

```bash
npm run build
```

## Run the linter

```bash
npm install
npm run build
npm run lint
```

## Running Tests

For integration and browser tests, we use a `rippled` node in standalone mode to test xrpl.js code against. To set this up, you can either configure and run `rippled` locally, or set up the Docker container `xrplf/xrpld` by [following these instructions](#integration-tests). The latter will require you to [install Docker](https://docs.docker.com/get-docker/).

### Unit Tests

```bash
npm install
npm run build
npm test
```

### Integration Tests

From the top-level xrpl.js folder (one level above `packages`), run the following commands:

```bash
npm install
# sets up the rippled standalone Docker container - you can skip this step if you already have it set up
docker run \
  --detach \
  --publish 6006:6006 \
  --volume "$PWD/.ci-config:/etc/xrpld/" \
  --name xrpld-service \
  xrplf/xrpld:develop --standalone
npm run build
npm run test:integration
```

Breaking down the command:
* `--detach` runs the container in the background so the terminal stays free.
* `--publish 6006:6006` exposes the admin WebSocket port on the host.
* `--volume "$PWD/.ci-config:/etc/xrpld/"` mounts the host directory containing `xrpld.cfg` and `validators.txt` into the container. The host path may be relative, but the container path must be absolute; `$PWD` is used so the command works regardless of where it's run from.
* `--name xrpld-service` names the container — this is the label shown by `docker ps` / `docker stats`.
* `xrplf/xrpld:develop` is the official xrpld image, rebuilt from the `develop` branch of `rippled`. Releases are tagged by version (for example `xrplf/xrpld:3.5.0`); there is no `:latest` tag, so always give one.
* `--standalone` is passed to the image's entrypoint (`xrpld`) to start the node in standalone mode.

Maintainers can run integration and browser tests against a private xrpld image by committing a version to `.github/xrpld-image.env`. Set `XRPLD_PRIVATE_VERSION` to the version without the `private-` prefix (for example, `XRPLD_PRIVATE_VERSION=3.3.0-rc2`); every workflow run triggered afterwards — including pull request runs — pulls `registry.gitlab.com/ripple/xrpledger/xrpld_package_deploy/xrpld-private:private-<version>`. Leave the value empty to use the default public image `xrplf/xrpld:develop`.

Private image access requires the repository variable `GITLAB_REGISTRY_USERNAME` and repository secret `GITLAB_REGISTRY_TOKEN`, configured with a GitLab deploy token that has `read_registry` access. These credentials are not exposed to fork pull requests, so a private version must be tested from a branch in this repository; a fork pull request with a private version set will fail fast rather than silently fall back.

Note to Contributors: When you're done, stop and remove the container with `docker stop xrpld-service && docker rm xrpld-service`.

### Faucet Tests

Faucet tests are designed to ensure the functionality of account funding and other interactions that require a funded wallet, typically by interacting with a Faucet service. These tests are crucial for verifying real-world scenarios where new accounts need to be activated on the XRP Ledger.

To run Faucet tests locally, you'll first need to ensure your development environment is set up and the project is built. Faucet tests do not require a locally running `rippled` instance to execute.

From the root directory of xrpl.js, run the following commands:

```bash
npm install
npm run build
npm run test:faucet
```

### Browser Tests

There are two ways to run browser tests.

One is in the browser - run `npm run build:browserTests` and open `test/localIntegrationRunner.html` in your browser.

The other is in the command line (this is what we use for CI) -

This should be run from the `xrpl.js` top level folder (one above the `packages` folder).

```bash
npm run build
# sets up the rippled standalone Docker container - you can skip this step if you already have it set up
# (see the Integration Tests section above for a breakdown of this command)
docker run \
  --detach \
  --publish 6006:6006 \
  --volume "$PWD/.ci-config:/etc/xrpld/" \
  --name xrpld-service \
  xrplf/xrpld:develop --standalone
npm run test:browser
```

## High Level Architecture

This is a monorepo, which means that there are multiple packages in a single GitHub repository using [Lerna](https://lerna.js.org/).

The 4 packages currently here are:

1. xrpl.js - The client library for interacting with the ledger.
2. ripple-binary-codec - A library for serializing and deserializing transactions for the ledger.
3. ripple-keypairs - A library for generating and using cryptographic keypairs.
4. ripple-address-codec - A library for encoding and decoding XRP Ledger addresses and seeds.
5. isomorphic - A collection of isomorphic implementations of crypto and utility functions.
6. secret-numbers - Generate XRPL Accounts with a number-based secret: 8 chunks of 6 digits.

Each package has it's own README which dives deeper into what it's main purpose is, and the core functionality it offers.
They also run tests independently as they were originally in separate repositories.

These are managed in a monorepo because often a change in a lower-level library will also require a change in xrpl.js, and so it makes sense to be able to allow for modifications of all packages at once without coordinating versions across multiple repositories.

Let's dive a bit into how xrpl.js is structured!

### The File Structure

Within the xrpl package, each folder has a specific purpose:

**Client** - This contains logic for handling the websocket connection to rippled servers.
**Models** - These types model LedgerObjects, Requests/Methods, and Transactions in order to give type hints and nice errors for users.
**Sugar** - This is where handy helper functions end up, like `submit`, `autofill`, and `getXRPBalance` amongst others.
**Utils** - These are shared functions which are useful for conversions, or internal implementation details within the library.
**Wallet** - This logic handles managing keys, addresses, and signing within xrpl.js

### Writing Tests for xrpl.js

For every file in `src`, we try to have a corresponding file in `test` with unit tests.

The goal is to maintain above 80% code coverage, and generally any new feature or bug fix should be accompanied by unit tests, and integration tests if applicable.

For an example of a unit test, check out the [autofill tests here](./packages/xrpl/test/client/autofill.test.ts).

If your code connects to the ledger (ex. Adding a new transaction type) it's handy to write integration tests to ensure that you can successfully interact with the ledger. Integration tests are generally run against a docker instance of rippled which contains the latest updates. Since standalone mode allows us to manually close ledgers, this allows us to run integration tests at a much faster rate than if we had to wait 4-5 seconds per transaction for the ledger to validate the transaction. [See above](#running-tests) for how to start up the docker container to run integration tests.

All integration tests should be written in the `test/integration` folder, with new `Requests` and `Transactions` tests being in their respective folders.

For an example of how to write an integration test for `xrpl.js`, you can look at the [Payment integration test](./packages/xrpl/test/integration/transactions/payment.test.ts).

## Generate reference docs

You can see the complete reference documentation at [`xrpl.js` docs](https://js.xrpl.org). You can also generate them locally using `typedoc`:

```bash
npm run docgen
```

This writes the docs to `docs/` at the top level. `docs/` is not committed: the `generate-documentation.yml` workflow builds the docs and deploys them to GitHub Pages.

## Updating `definitions.json`

> **Note:** The previous workflow that generated definitions from rippled source files is deprecated. The generation script is being updated to use the `server_definitions` WebSocket command against a running rippled node instead. Until that work is complete, update definitions.json manually:

1. Start a rippled node from the develop branch.
2. Send the `server_definitions` command via WebSocket and copy the response `result` into `packages/ripple-binary-codec/src/enums/definitions.json`.

## Adding and removing packages

`xrpl.js` uses `lerna` and `npm`'s workspaces features to manage a monorepo.
Adding and removing packages requires a slightly different process than normal
as a result.

### Adding or removing development dependencies

`xrpl.js` strives to use the same development dependencies in all packages.
You may add and remove dev dependencies like normal:

```bash
### adding a new dependency
npm install --save-dev abbrev
### removing a dependency
npm uninstall --save-dev abbrev
```

### Adding or removing runtime dependencies

You need to specify which package is changing using the `-w` flag:

```bash
### adding a new dependency to `xrpl`
npm install abbrev -w xrpl
### adding a new dependency to `ripple-keypairs`
npm install abbrev -w ripple-keypairs
### removing a dependency
npm uninstall abbrev -w xrpl
```

## Updating the Docker container for CI

In order to test the library, we need to enable the latest amendments in the docker container.
This requires updating the `/.ci-config/rippled.cfg` file with the hashes and names of new amendments.

In order to update the list, follow these steps from the top level of the library:
1. Run `node ./.ci-config/getNewAmendments.js`
2. If there are any new amendment hashes, add a comment to the end of `/.ci-config/rippled.cfg` with the date
   - `Ex. "# Added August 9th, 2023"`
3. For each hash printed out by the script, add the hash and name to the config file.
   - Ex. `B2A4DB846F0891BF2C76AB2F2ACC8F5B4EC64437135C6E56F3F859DE5FFD5856 ExpandedSignerList`
   - You can look up the name by searching for the hash on https://xrpl.org/known-amendments.html
4. Push your changes

Note: The same updated config can be used to update xrpl-py's CI as well.


## Release process + checklist

## PR process

- [ ] Your changes should be on a branch.
- [ ] Your changes should have unit tests.
- [ ] Lint the code with `npm lint`
- [ ] Build your code with `npm build`
- [ ] Run the unit tests with `npm test`
- [ ] Get a full code review (see [Code review](#code-review)).
- [ ] Merge your branch into `main` and push to github.
- [ ] Ensure that all tests passed on the last CI that ran on `main`.

## Code review

A PR can merge into `main` when it has:

- **One approving review** from a maintainer with write access.
- **All required checks passing**, including:
  - the unit and integration tests;
  - `ai-review`, the XRPLF AI Reviewer (see [The AI reviewer](#the-ai-reviewer));
  - `second-review`, which only matters on PRs labeled `needs-second-reviewer` (see below).

Approving a PR means you reviewed it yourself. The AI reviewer is an extra check, not a replacement for your review.

### When a PR needs a second review

Add the `needs-second-reviewer` label when one reviewer shouldn't be the only line of defense. The first reviewer usually adds it; authors who can add labels should add it themselves. Use it for:

- Binary serialization or encoding: `ripple-binary-codec`, `definitions.json`, `ripple-address-codec`.
- Keys, signing and cryptography: `ripple-keypairs`, `secret-numbers`, `@xrplf/mpt-crypto`, wallet signing, multisigning and `Batch`.
- Breaking changes to the public API.
- Security fixes.
- Release, publishing or CI changes under `.github/`.
- Large or cross-cutting changes that the first reviewer can't fully verify alone.

On a labeled PR, the `second-review` check fails until two reviewers with write access have approved. Only each reviewer's latest review counts, and bot approvals never count. The check updates about a minute after each push, label change or review. Don't remove the label to get around the check; if it was added by mistake, ask the maintainer who added it.

### The AI reviewer

The XRPLF AI Reviewer posts the `ai-review` check and inline comments on every PR.

- **When it runs:** automatically on each push to a PR opened from a branch in this repo. On PRs from forks, the check stays pending until a maintainer comments `/ai-review` on the PR.
- **What fails the check:** an unresolved finding of high or critical severity. Medium and low findings are posted as comments and don't block. Documentation and `*.md` files never block.
- **Fixing a finding:** push a fix. Each push gets a fresh review, and the check updates when it finishes.
- **False positives:** reply to the finding with `False positive:` followed by a short reason, for example `False positive: PKG_NAME is validated to [a-z0-9-] above, so it can't contain "/"`. The finding won't be raised again on that PR. If you have write access, the check is recomputed right away, and the bot replies `Dismissed by @you — gate updated`. If you don't, the check stays failed until a maintainer agrees, either by replying `False positive:` on the same finding or with an override.
- **Overrides:** a maintainer can comment `/ai-review override <reason>` to mark the current commit as passing. Overrides are logged. Use them when a dismissal doesn't apply, and give a real reason.
- **Only dismiss findings that are actually wrong.** Disagreement replies teach the reviewer what not to flag in this repo, so dismissing a valid finding makes future reviews worse.
- **If the check stays pending** for more than about 15 minutes on a PR from this repo, the reviewer service may be down. Ask a repository admin.

## Release

1. Checkout `main` (or your beta branch) and `git pull`.
2. Create a new branch (`git checkout -b <BRANCH_NAME>`) to capture updates that take place during this process.
3. Update `HISTORY.md` to reflect release changes.

   - [ ] Update the version number and release date, and ensure it lists the changes since the previous release.

5. Run `npm run clean` to delete previously generated artifacts.
6. Run `npm run build` to triple check the build still works
7. Run `npx lerna version --no-git-tag-version` - This bumps the package versions.

   - For each changed package, pick what the new version should be. Lerna will bump the versions, commit version bumps to `main`, and create a new git tag for each published package.
   - If you do NOT want to update the package number, choose "Custom Version" and set the version to be the same as the existing version. Lerna will not publish any changes in this case.
   - If publishing a beta, make sure that the versions are all of the form `a.b.c-beta.d`, where `a`, `b`, and `c` are identical to the last normal release except for one, which has been incremented by 1.

8. Run `npm i` to update the package-lock with the updated versions.
9. Create a new PR from this branch into `main` and merge it (you can directly merge into the beta branch for a beta).
10. Checkout `main` and `git pull` (you can skip this step for a beta since you already have the latest version of the beta branch).
11. Actually publish the packages with one of the following:

    - Stable release: Run `npx lerna publish from-package --yes`
    - Beta release: Run `npx lerna publish from-package --dist-tag beta --yes`
      Notice this allows developers to install the package with `npm add xrpl@beta`

12. If requested, enter your [npmjs.com](https://npmjs.com) OTP (one-time password) to complete publication.

    NOW YOU HAVE PUBLISHED! But you're not done; we have to notify people!

13. Run `git tag <tagname> -m <tagname>`, where `<tagname>` is the new package and version (e.g. `xrpl@2.1.1`), for each version released.
14. Run `git push --follow-tags`, to push the tags to Github.

15. On GitHub, click the "Releases" link on the right-hand side of the page.

16. Repeat for each release:

    1. Click "Draft a new release"
    2. Click "Choose a tag", and choose a tag that you just created.
    3. Edit the name of the release to match the tag (IE \<package\>@\<version\>) and edit the description as you see fit.

17. Send an email to [xrpl-announce](https://groups.google.com/g/xrpl-announce).
18. Lastly, send a similar message to the XRPL Discord in the [`javascript` channel](https://discord.com/channels/886050993802985492/886053111179915295). The message should include:
    1. The version changes for xrpl libraries
    2. A link to the more detailed changes
    3. Highlights of important changes


## Mailing Lists

We have a low-traffic mailing list for announcements of new `xrpl.js` releases. (About 1 email every couple of weeks)

- [Subscribe to xrpl-announce](https://groups.google.com/g/xrpl-announce)

If you're using the XRP Ledger in production, you should run a [rippled server](https://github.com/ripple/rippled) and subscribe to the ripple-server mailing list as well.

- [Subscribe to ripple-server](https://groups.google.com/g/ripple-server)
