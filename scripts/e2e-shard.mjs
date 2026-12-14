#!/usr/bin/env node
/**
 * Run a balanced slice of the Playwright suite.
 *
 * Playwright's built-in `--shard` keeps every test of a spec file on the same
 * shard, so a single large file (observation.spec.ts, 60 tests) becomes the
 * critical path no matter how many shards are used. This wrapper assigns tests
 * within each file round-robin, so every shard gets the same mix of files and
 * roughly the same number of tests.
 *
 * Usage:
 *   node scripts/e2e-shard.mjs --shard=3/8 [playwright args...]
 *
 * Without --shard it simply forwards to `playwright test`.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
const shardArgIndex = argv.findIndex(
  (arg) => arg === "--shard" || arg.startsWith("--shard="),
);
let shard = null;
if (shardArgIndex !== -1) {
  const raw =
    argv[shardArgIndex] === "--shard"
      ? argv[shardArgIndex + 1]
      : argv[shardArgIndex].slice("--shard=".length);
  const match = /^(\d+)\/(\d+)$/.exec(raw ?? "");
  if (!match) {
    console.error(`Invalid --shard value: ${raw ?? ""} (expected N/M)`);
    process.exit(2);
  }
  shard = { current: Number(match[1]), total: Number(match[2]) };
  if (shard.current < 1 || shard.current > shard.total) {
    console.error(`Invalid --shard value: ${raw}`);
    process.exit(2);
  }
  argv.splice(shardArgIndex, argv[shardArgIndex] === "--shard" ? 2 : 1);
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

function runPlaywright(args) {
  return spawnSync(pnpm, ["exec", "playwright", "test", ...args], {
    stdio: "inherit",
  });
}

if (!shard) {
  const result = runPlaywright(argv);
  process.exit(result.status ?? 1);
}

const listArgs = ["--list", "--reporter=json"];
// The caller's reporter/output options must not be forwarded twice: the
// listing has to stay machine-readable JSON. Handle both `--flag=value` and
// `--flag value`.
for (let index = 0; index < argv.length; index++) {
  const arg = argv[index];
  if (arg === "--reporter" || arg === "--output") {
    index++;
    continue;
  }
  if (arg.startsWith("--reporter=") || arg.startsWith("--output=")) continue;
  listArgs.push(arg);
}
const listEnv = { ...process.env };
// When this is set, --list writes JSON to the file and prints a text list to
// stdout instead. The shard planner needs the JSON on stdout.
delete listEnv.PLAYWRIGHT_JSON_OUTPUT_NAME;
const listed = execFileSync(pnpm, ["exec", "playwright", "test", ...listArgs], {
  encoding: "utf8",
  maxBuffer: 128 * 1024 * 1024,
  env: listEnv,
});
const report = JSON.parse(listed);

/** @type {{ file: string, line: number, column: number, project: string, titlePath: string[] }[]} */
const tests = [];

function collect(suite, ancestors) {
  // The outer suite title is the spec file name; it is part of the location,
  // not of the test title path.
  const isFileSuite = suite.file && suite.title === path.basename(suite.file);
  const titles =
    isFileSuite || !suite.title ? ancestors : [...ancestors, suite.title];
  for (const spec of suite.specs ?? []) {
    const project = spec.tests?.[0]?.projectName ?? "chromium";
    tests.push({
      file: spec.file,
      line: spec.line,
      column: spec.column,
      project,
      titlePath: [...titles, spec.title],
    });
  }
  for (const child of suite.suites ?? []) collect(child, titles);
}

for (const suite of report.suites ?? []) collect(suite, []);

if (tests.length === 0) {
  console.error("No tests matched; refusing to report a false success.");
  process.exit(1);
}

// Round-robin per file: a large file is spread over every shard instead of
// landing entirely on one of them. Rotating the starting shard per file keeps
// the remainder (one extra test for small files) evenly distributed too.
const byFile = new Map();
for (const test of tests) {
  const group = byFile.get(test.file) ?? [];
  group.push(test);
  byFile.set(test.file, group);
}

const selected = [];
let fileIndex = 0;
for (const group of byFile.values()) {
  const offset = fileIndex % shard.total;
  group.forEach((test, index) => {
    if ((index + offset) % shard.total === shard.current - 1)
      selected.push(test);
  });
  fileIndex++;
}

if (selected.length === 0) {
  console.error(
    `Shard ${shard.current}/${shard.total} has no tests; refusing to report a false success.`,
  );
  process.exit(1);
}

const listFile = path.join(
  mkdtempSync(path.join(tmpdir(), "tolo-e2e-shard-")),
  `shard-${shard.current}-of-${shard.total}.txt`,
);
const lines = selected.map(
  (test) =>
    `[${test.project}] › ${test.file}:${test.line}:${test.column} › ${test.titlePath.join(" › ")}`,
);
writeFileSync(listFile, `${lines.join("\n")}\n`, "utf8");

console.log(
  `Shard ${shard.current}/${shard.total}: ${selected.length}/${tests.length} tests (${byFile.size} files)`,
);
const result = runPlaywright([`--test-list=${listFile}`, ...argv]);
process.exit(result.status ?? 1);
