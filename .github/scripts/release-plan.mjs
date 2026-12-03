#!/usr/bin/env node
/* eslint-disable no-console -- CI script: progress and errors go to the log */
// Decides which packages a Release Pipeline run releases, and in what order.
// Run from the root of a release-branch checkout.
//
// A package is released when its version on the release branch is not on npm
// yet; it is then published, tagged <folder>@<version>, and gets a GitHub
// release. A version already on npm is never published or tagged again, so a
// new run after a failed one releases only the packages that run did not.
// Packages are ordered so that each one comes after the packages it depends on.
//
// Env:   PACKAGES      optional comma or space separated folders under packages/
//                     to release; empty = every package not yet on npm
//        NPM_DIST_TAG  dist-tag, as validated by the workflow ('latest' = stable)
// Writes the plan as JSON to stdout. Exits 1, listing every problem, when the
// run must stop; nothing has been published at that point.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import semver from "semver";

const STABLE = /^\d+\.\d+\.\d+$/u;
const PRERELEASE = /^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/u;
const DIST_TAG = process.env.NPM_DIST_TAG || "latest";
const IS_BETA = DIST_TAG !== "latest";

const errors = [];
const run = (cmd, args) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

// Workspace packages and their dependencies on each other.
const packages = new Map();
for (const dir of readdirSync("packages").sort()) {
  const file = join("packages", dir, "package.json");
  if (!existsSync(file)) continue;
  const pkg = JSON.parse(readFileSync(file, "utf8"));
  if (pkg.private) continue;
  packages.set(pkg.name, {
    dir,
    name: pkg.name,
    version: pkg.version,
    tag: `${dir}@${pkg.version}`,
    deps: {
      ...pkg.dependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    },
  });
}
const internalDeps = (pkg) =>
  Object.entries(pkg.deps).filter(([name]) => packages.has(name));

// Versions on npm. Only "never published" (E404) means none: any other
// failure stops the run, so an npm outage is never read as "not published".
function npmVersions(name) {
  try {
    const versions = JSON.parse(
      run("npm", ["view", name, "versions", "--json"]),
    );
    return Array.isArray(versions) ? versions : [versions];
  } catch (err) {
    let code;
    try {
      code = JSON.parse(err.stdout).error.code;
    } catch {
      code = err.message.split("\n")[0];
    }
    if (code === "E404") return [];
    console.error(
      `❌ npm view ${name} failed (${code}). Nothing was released.`,
    );
    return process.exit(1);
  }
}

const tags = new Set(run("git", ["tag", "-l"]).split("\n"));

for (const p of packages.values()) {
  const published = npmVersions(p.name);
  p.onNpm = published.includes(p.version);
  p.highestStable =
    published.filter((v) => STABLE.test(v)).sort(semver.rcompare)[0] ?? null;
}

const requested = [
  ...new Set((process.env.PACKAGES ?? "").split(/[\s,]+/u).filter(Boolean)),
];
let selected;
if (requested.length > 0) {
  const byDir = new Map([...packages.values()].map((p) => [p.dir, p]));
  selected = [];
  const skipped = [];
  for (const dir of requested) {
    const p = byDir.get(dir);
    if (!p) errors.push(`'${dir}' is not a package folder under packages/.`);
    // Skipped rather than refused, so a new run with the same inputs after a
    // failed one releases only the rest.
    else if (p.onNpm) skipped.push(p);
    else selected.push(p);
  }
  for (const p of skipped) {
    console.error(`ℹ️ ${p.name}@${p.version} is already on npm; skipping it.`);
  }
  if (selected.length === 0 && skipped.length > 0) {
    errors.push(
      "Every listed package version is already on npm; bump the versions to release.",
    );
  }
} else {
  selected = [...packages.values()].filter((p) => !p.onNpm);
  if (selected.length === 0) {
    errors.push(
      "Every package version on this branch is already on npm; bump the versions to release.",
    );
  }
}

// Versions.
for (const p of selected) {
  if (!semver.valid(p.version)) {
    errors.push(`${p.name}@${p.version} is not a valid version.`);
  } else if (!IS_BETA && !STABLE.test(p.version)) {
    errors.push(
      `${p.name}@${p.version}: with npmjs_dist_tag 'latest', the version must be x.y.z.`,
    );
  } else if (
    !IS_BETA &&
    p.highestStable &&
    semver.lte(p.version, p.highestStable)
  ) {
    errors.push(
      `${p.name}@${p.version} is not above ${p.highestStable}, the highest stable version on npm. Publish a backport under a non-'latest' dist-tag.`,
    );
  }
  if (tags.has(p.tag)) {
    errors.push(
      `Tag ${p.tag} exists, but ${p.name}@${p.version} is not on npm.`,
    );
  }
}

// Dependencies. A range must accept the version on this branch, or npm would
// install a different version than the one tested; that version must also be
// on npm already or be released earlier in this run.
const inRun = new Set(selected.map((p) => p.name));
for (const p of selected) {
  for (const [name, range] of internalDeps(p)) {
    const dep = packages.get(name);
    if (!semver.satisfies(dep.version, range)) {
      errors.push(
        `${p.name}@${p.version} depends on ${name} '${range}', which does not include ${dep.version} on this branch. Set it to '^${dep.version}'.`,
      );
    } else if (!inRun.has(name) && !dep.onNpm) {
      errors.push(
        `${p.name}@${p.version} needs ${name}@${dep.version}, which is not on npm and not in this run. Add '${dep.dir}' to package_name, or leave package_name empty.`,
      );
    }
  }
}

// Order: each package after its dependencies; ties by name, so the same set
// always gives the same order.
const ordered = [];
const waiting = new Map(selected.map((p) => [p.name, p]));
while (waiting.size > 0) {
  // Ready: no dependency of it is still waiting to be released in this run.
  const ready = [...waiting.values()]
    .filter((p) => internalDeps(p).every(([name]) => !waiting.has(name)))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (ready.length === 0) {
    errors.push(`Dependency cycle between: ${[...waiting.keys()].join(", ")}.`);
    break;
  }
  ordered.push(ready[0]);
  waiting.delete(ready[0].name);
}

if (errors.length > 0) {
  console.error(`❌ ${errors.length} problem(s); nothing was released:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const xrpl = ordered.find((p) => p.dir === "xrpl");
const summary =
  ordered.length === 1
    ? `${ordered[0].name} ${ordered[0].version}`
    : xrpl
      ? `xrpl ${xrpl.version} and ${ordered.length - 1} other package${ordered.length > 2 ? "s" : ""}`
      : `${ordered.length} packages`;
// GitHub's "Latest" badge: xrpl if it is in the run, else the last package.
const latest = IS_BETA ? null : (xrpl ?? ordered.at(-1));

console.log(
  JSON.stringify(
    {
      dist_tag: DIST_TAG,
      is_beta: IS_BETA,
      // The sec review is skipped only if every package is a prerelease
      // published under a non-'latest' tag.
      skip_sec_review:
        IS_BETA && ordered.every((p) => PRERELEASE.test(p.version)),
      summary,
      packages: ordered.map((p) => ({
        dir: p.dir,
        name: p.name,
        version: p.version,
        tag: p.tag,
        make_latest: p === latest,
      })),
    },
    null,
    2,
  ),
);
