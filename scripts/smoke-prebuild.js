"use strict";

/**
 * Smoke-loads the native addon via node-gyp-build.
 * Pass --prebuild-only to require a binary from this package's prebuilds.
 * Otherwise the loader prefers ./build for local/CI rebuild verification.
 */
const path = require("node:path");
const prebuildOnly = process.argv.includes("--prebuild-only");
if (prebuildOnly) {
  process.env.PREBUILDS_ONLY = "1";
}
const load = require("node-gyp-build");

const root = path.join(__dirname, "..");
const binary = load.resolve(root);
if (prebuildOnly) {
  const relative = path.relative(path.join(root, "prebuilds"), binary);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error(`expected a package prebuild, resolved ${binary}`);
  }
}
const addon = require(binary);
const required = ["start", "stop", "kick", "isRunning"];

for (const name of required) {
  if (typeof addon[name] !== "function") {
    console.error(`missing export: ${name}`);
    process.exit(1);
  }
}

const started = addon.start(
  {
    freezeThresholdMs: 1000,
    heartbeatMs: 1000,
    logTarget: "file",
    logFile: path.join(require("node:os").tmpdir(), `watchdog-smoke-${process.pid}.log`),
  },
  () => {},
);

if (!started) {
  console.error("start() failed");
  process.exit(1);
}

addon.stop();
console.log("smoke:prebuild ok", process.platform, process.arch);
