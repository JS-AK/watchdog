"use strict";

const { performance } = require("node:perf_hooks");
const { spawnSync } = require("node:child_process");

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const watchdog = require("../src/index.js");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function busyWait(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // intentionally block the event loop
  }
}

describe("hardening: start/stop stress", () => {
  before(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
  });

  after(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
  });

  it("survives rapid start/stop cycles", () => {
    const logFile = path.join(
      os.tmpdir(),
      `watchdog-stress-cycle-${process.pid}.log`,
    );

    for (let i = 0; i < 30; i += 1) {
      assert.equal(
        watchdog.start({
          freezeThresholdMs: 200,
          heartbeatMs: 100,
          logTarget: "file",
          logFile,
        }),
        true,
        `start failed on iteration ${i}`,
      );
      assert.equal(watchdog.isRunning(), true);
      watchdog.stop();
      assert.equal(watchdog.isRunning(), false);
    }

    try {
      fs.unlinkSync(logFile);
    } catch {
      // ignore
    }
  });
});

describe("hardening: repeated freezes", () => {
  const logFile = path.join(
    os.tmpdir(),
    `watchdog-stress-freeze-${process.pid}-${Date.now()}.log`,
  );

  before(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
  });

  after(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
    try {
      fs.unlinkSync(logFile);
    } catch {
      // ignore
    }
  });

  it("detects multiple sequential freezes", async () => {
    const recovered = [];
    watchdog.on("recovered", (event) => recovered.push(event));

    assert.equal(
      watchdog.start({
        freezeThresholdMs: 120,
        heartbeatMs: 80,
        logTarget: "file",
        logFile,
      }),
      true,
    );

    await sleep(60);
    busyWait(280);
    await sleep(200);
    busyWait(280);
    await sleep(200);
    busyWait(280);
    await sleep(250);

    watchdog.stop();

    assert.ok(
      recovered.length >= 3,
      `expected >=3 recoveries, got ${recovered.length}`,
    );

    const freezeIds = recovered.map((event) => event.freeze_id);
    assert.equal(new Set(freezeIds).size, freezeIds.length);
    for (const event of recovered) {
      assert.ok(event.duration_ms >= 200);
      assert.ok(event.rss_mb > 0);
    }
  });
});

describe("hardening: failure modes", () => {
  before(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
  });

  after(() => {
    watchdog.stop();
    watchdog.removeAllListeners();
  });

  it("does not crash when log file path is not writable", async () => {
    const badPath = path.join(
      os.tmpdir(),
      `watchdog-missing-${process.pid}-${Date.now()}`,
      "nested",
      "watchdog.log",
    );

    const events = [];
    const onEvent = (event) => events.push(event);
    watchdog.on("event", onEvent);

    assert.equal(
      watchdog.start({
        freezeThresholdMs: 100,
        heartbeatMs: 80,
        logTarget: "file",
        logFile: badPath,
      }),
      true,
    );

    await sleep(60);
    // Extra headroom for slow CI (e.g. macos-15-intel): unwritable file
    // sink must not block freeze detection / JS event delivery.
    busyWait(400);
    await sleep(350);
    watchdog.off("event", onEvent);
    watchdog.stop();
    await sleep(80);

    const types = events.map((event) => event.event);
    assert.ok(types.includes("freeze_started"), `missing started: ${types}`);
    assert.ok(types.includes("freeze_recovered"), `missing recovered: ${types}`);
    assert.equal(fs.existsSync(badPath), false);
  });

  it("emits freeze_recovered when stopped during a freeze", async () => {
    const logFile = path.join(
      os.tmpdir(),
      `watchdog-stop-freeze-${process.pid}-${Date.now()}.log`,
    );
    const events = [];
    const onEvent = (event) => events.push(event);
    watchdog.on("event", onEvent);

    assert.equal(
      watchdog.start({
        freezeThresholdMs: 100,
        heartbeatMs: 80,
        logTarget: "file",
        logFile,
      }),
      true,
    );

    await sleep(40);
    busyWait(280);
    watchdog.stop();
    // Allow released TSFN callbacks to drain onto the event loop.
    await sleep(80);

    watchdog.off("event", onEvent);

    const types = events.map((event) => event.event);
    assert.ok(types.includes("freeze_started"), `missing started: ${types}`);
    assert.ok(
      types.includes("freeze_recovered"),
      `missing recovered on stop: ${types}`,
    );

    const lines = fs
      .readFileSync(logFile, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
    assert.ok(lines.some((event) => event.event === "freeze_recovered"));

    try {
      fs.unlinkSync(logFile);
    } catch {
      // ignore
    }
  });

  it("keeps process alive after invalid start config", () => {
    assert.throws(
      () =>
        watchdog.start({
          freezeThresholdMs: -1,
        }),
      RangeError,
    );
    assert.equal(watchdog.isRunning(), false);
    assert.equal(watchdog.getConfig(), null);
  });
});

describe("hardening: review regressions", () => {
  it("requires a package prebuild even when a local build can load", () => {
    const root = path.join(__dirname, "..");
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "watchdog-prebuild-"));
    const scripts = path.join(directory, "scripts");
    const build = path.join(directory, "build", "Release");
    const prebuilds = path.join(directory, "prebuilds", `${process.platform}-${process.arch}`);
    try {
      for (const folder of [scripts, build, prebuilds]) {
        fs.mkdirSync(folder, {recursive: true});
      }
      fs.copyFileSync(path.join(root, "scripts", "smoke-prebuild.js"), path.join(scripts, "smoke-prebuild.js"));
      const binary = require("node-gyp-build").resolve(root);
      fs.copyFileSync(binary, path.join(build, "watchdog.node"));
      const options = {
        cwd: directory,
        encoding: "utf8",
        timeout: 10000,
        env: {
          ...process.env,
          NODE_PATH: path.dirname(path.dirname(require.resolve("node-gyp-build/package.json"))),
          PREBUILDS_ONLY: "",
        },
      };
      const run = (...args) => spawnSync(process.execPath, [path.join(scripts, "smoke-prebuild.js"), ...args], options);
      const local = run();
      assert.ifError(local.error);
      assert.equal(local.status, 0, local.stderr);
      const missing = run("--prebuild-only");
      assert.ifError(missing.error);
      assert.notEqual(missing.status, 0);
      fs.copyFileSync(binary, path.join(prebuilds, `watchdog.abi${process.versions.modules}.node`));
      const shipped = run("--prebuild-only");
      assert.ifError(shipped.error);
      assert.equal(shipped.status, 0, shipped.stderr);
    } finally {
      fs.rmSync(directory, {recursive: true, force: true});
    }
  });

  it("cleans up an active profiler when the process or worker exits", () => {
    const workload = `
      const watchdog = require('./src');
      watchdog.start({freezeThresholdMs: 100, captureStack: {mode: 'profile'}});
      const end = Date.now() + 400;
      while (Date.now() < end) {}
    `;
    for (const script of [
      workload,
      `const {Worker} = require('node:worker_threads');
       new Worker(${JSON.stringify(workload)}, {eval: true});`,
    ]) {
      const result = spawnSync(process.execPath, ["-e", script], {
        cwd: path.join(__dirname, ".."),
        encoding: "utf8",
        timeout: 10000,
      });
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stderr);
    }
  });

  it("stops profile mode promptly before and during a freeze", async () => {
    const events = [];
    watchdog.on("recovered", event => events.push(event));
    try {
      for (const blockMs of [0, 500, 0, 500]) {
        watchdog.start({
          freezeThresholdMs: 100,
          heartbeatMs: 100,
          captureStack: { mode: "profile" },
        });
        busyWait(blockMs);
        const startedAt = performance.now();
        watchdog.stop();
        assert.ok(performance.now() - startedAt < 400, "stop must not wait for an isolate interrupt timeout");
        await sleep(100);
      }
      assert.equal(events.length, 2);
      for (const event of events) {
        assert.equal(event.stack_mode, "profile");
        assert.equal(event.stack_status, "ok");
        assert.ok(event.stack_samples.length > 0);
      }
    } finally {
      watchdog.stop();
      watchdog.removeAllListeners();
    }
  });

  it("preserves recovered profiles when stop overlaps recovery", async () => {
    const events = [];
    watchdog.on("recovered", event => events.push(event));
    try {
      for (const delay of [0, 40, 80]) {
        watchdog.start({
          freezeThresholdMs: 100,
          captureStack: { mode: "profile" },
        });
        busyWait(500);
        await sleep(delay);
        watchdog.stop();
        await sleep(100);
      }
      assert.equal(events.length, 3);
      for (const event of events) {
        assert.equal(event.stack_status, "ok");
        assert.equal(event.stack_mode, "profile");
        assert.ok(event.stack_samples.length > 0);
        assert.deepEqual(event.stack, event.stack_samples[0].stack);
      }
    } finally {
      watchdog.stop();
      watchdog.removeAllListeners();
    }
  });

  it("delivers recovery after a burst of stack samples followed by stop", async () => {
    const events = [];
    watchdog.on("event", event => events.push(event));
    try {
      watchdog.start({freezeThresholdMs: 100, heartbeatMs: 20, captureStack: true});
      await sleep(50);
      busyWait(1800);
      watchdog.stop();
      await sleep(150);
      assert.ok(events.some(event => event.event === "freeze_stack"));
      assert.equal(events.filter(event => event.event === "freeze_started").length, 1);
      assert.equal(events.filter(event => event.event === "freeze_recovered").length, 1);
      assert.equal(events.at(-1).event, "freeze_recovered");
    } finally {
      watchdog.stop();
      watchdog.removeAllListeners();
    }
  });

  it("isolates queued events across restarts and preserves source bytes", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "watchdog-runs-"));
    const logFile = path.join(directory, "events.log");
    const config = { logTarget: "file", logFile, freezeThresholdMs: 100 };
    const first = "first\0run";
    const all = [];
    const next = [];
    const once = [];
    try {
      watchdog.on("recovered", event => all.push(event.source));
      watchdog.start({ ...config, source: first });
      busyWait(320);
      watchdog.stop();
      watchdog.on("event", event => next.push(event.source));
      watchdog.start({ ...config, source: "second" });
      watchdog.once("recovered", event => once.push(event.source));
      await sleep(150);
      assert.deepEqual(next, []);
      assert.deepEqual(once, []);
      assert.deepEqual(all, [first]);
      assert.equal(JSON.parse(fs.readFileSync(logFile, "utf8").split("\n")[0]).source, first);
      busyWait(320);
      watchdog.stop();
      await sleep(150);
      assert.deepEqual(all, [first, "second"]);
      assert.deepEqual(next, ["second", "second"]);
      assert.deepEqual(once, ["second"]);
    } finally {
      watchdog.stop();
      watchdog.removeAllListeners();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it("closes the log on stop and reopens it after restart", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "watchdog-close-"));
    const logFile = path.join(directory, "watchdog.log");
    try {
      watchdog.start({logTarget: "file", logFile, freezeThresholdMs: 100});
      busyWait(300);
      watchdog.stop();
      fs.renameSync(logFile, logFile + ".old");
      watchdog.start({logTarget: "file", logFile, freezeThresholdMs: 100});
      busyWait(300);
      watchdog.stop();
      for (const file of [logFile, logFile + ".old"]) {
        const events = fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
        assert.equal(events.at(-1).event, "freeze_recovered");
      }
      await sleep(50);
    } finally {
      watchdog.stop();
      // Release a retained handle on older addons before removing test files.
      watchdog.start({logTarget: "stderr"});
      watchdog.stop();
      fs.rmSync(directory, {recursive: true, force: true});
    }
  });

  it("normalizes tiny thresholds and detects a real freeze", async () => {
    const events = [];
    watchdog.on("event", event => events.push(event));
    try {
      watchdog.start({freezeThresholdMs: 1, heartbeatMs: 100});
      assert.equal(watchdog.getConfig().freezeThresholdMs, 50);
      await sleep(200);
      assert.equal(events.length, 0);
      busyWait(300);
      await sleep(100);
      watchdog.stop();
      assert.ok(events.some(event => event.event === "freeze_started"));
      assert.ok(events.some(event => event.event === "freeze_recovered"));
      assert.ok(events.every(event => event.threshold_ms === 50));
    } finally {
      watchdog.stop();
      watchdog.removeAllListeners();
    }
  });
});
