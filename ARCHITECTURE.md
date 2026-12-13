# @js-ak/watchdog Architecture

## Overview

The library is an **in-process** N-API addon loaded into the Node.js process.

```text
Node.js process
   │
   ├── require('@js-ak/watchdog')
   │     └── JS kick timer (event-loop progress marker)
   │
   ▼
+---------------------------+
| C++ N-API addon           |
|---------------------------|
| Watchdog monitor thread   |
| Logger                    |
| Metrics sampler           |
| Stack capture (opt-in)    |
+---------------------------+
```

Lifecycle:

1. App calls `watchdog.start(config)`.
2. JS layer starts a kick timer; addon starts the monitor thread.
3. On freeze / recovery — emit native JSON logs and queue JS events.
   Heartbeats are written to native logs only (not bridged to JS).
4. App calls `watchdog.stop()` — stop timer, join monitor thread, clear bridge.

## Core Runtime Components (v1)

### 1) JS API Layer

Responsibilities:

- parse and validate config;
- expose `start()`, `stop()`, event subscriptions;
- drive the event-loop progress marker via periodic `kick()`;
- map native events into JS-friendly payloads.

### 2) Native Watchdog Engine (N-API)

Responsibilities:

- maintain timing state;
- run watchdog monitor thread;
- schedule event-loop-safe callbacks;
- emit structured events for logging/event bridge.

Design principles:

- no HandleScope / JS execution from the watchdog monitor thread;
- `RequestInterrupt` from the monitor is allowed (thread-safe); stack walk runs on the isolate thread;
- thread-safe state via atomics/minimal locking;
- deterministic start/stop lifecycle.

### 3) Logger Subsystem

Responsibilities:

- JSON Lines output;
- sinks: `stderr`, `file`, or `both`;
- best-effort writes with fallback behavior;
- every line includes fixed `lib: "js-ak/watchdog"`; optional `source` from config;
- file handle stays open; heartbeats skip file `flush` (stderr always `fflush`);
- optional size cap (`logMaxBytes`): rotate to `<logFile>.1` (one backup) then reopen.

Event classes:

- `freeze_started`
- `freeze_heartbeat` (native JSON Lines only; not delivered to JS)
- `freeze_recovered`
- `freeze_stack` (optional; when `captureStack` is enabled)

### 4) Stack / profile capture (opt-in)

**Interrupt mode** (`mode: "interrupt"`, including `captureStack: true`):

When enabled, the monitor thread calls V8 `RequestInterrupt`.
The interrupt callback runs on the isolate thread, captures `v8::StackTrace`,
and only stashes frames (+ queues a pending event). The monitor thread then
writes `freeze_stack` / notifies JS — never logger or N-API from the interrupt.

- Default sampling: on `freeze_started` and each `freeze_heartbeat` (`on: "both"`).
- Each freeze tracks up to 32 distinct interrupt stacks. When full, a new
  stack replaces a least frequent candidate and starts at one hit. Counts
  for evicted stacks are lost. On recovery, `stack_samples` contains the top
  `maxSamples` candidates by count and `stack` holds the highest ranked one.
- A single interrupt sample is not reliable attribution under many concurrent
  async handlers (often only `processTicksAndRejections`); the sample line is
  the safepoint after native work, not always the hottest statement.

**Profile mode** (`mode: "profile"`):

- Arms V8 `CpuProfiler` when lag ≥ `freezeThresholdMs / 2`; discards if lag
  drops without a freeze; on recover stops and attaches top hit-count paths as
  `stack_samples` with `stack_mode: "profile"` (no live `freeze_stack` events).
- Paths that match after truncation to `maxFrames` share a hit count before
  ranking and applying `maxSamples`.
- Start/stop/dispose run only on the isolate thread. The monitor uses
  `RequestInterrupt`; explicit stop and environment cleanup finish and dispose
  the profiler directly after joining the monitor.
- Adds sampling overhead while armed; still experimental / ABI-gated.

Shared:

- Sync I/O / native blocks may yield `stack_status: "unavailable"`.
- `freeze_stack` reuses `rss_mb` / `cpu_pct` from the latest lifecycle event.
- Implemented in-core (experimental); not a separate package.

## Freeze Detection Model

Conceptual state machine:

- **Healthy**: heartbeat/tick observed in expected window.
- **Frozen**: threshold exceeded; emit `freeze_started` once.
- **Frozen+Heartbeat**: emit periodic `freeze_heartbeat` to native logs (JS bridge skipped).
- **Recovered**: event loop responds again; emit `freeze_recovered` with duration.

Thresholds below 50 ms normalize to 50 ms in both JS and native entry points.
The monitor polls every 20 ms and the JS kick timer runs every 10 to 50 ms.
The event bridge allows one pending stack callback; lifecycle events remain
enqueueable while additional stack callbacks are skipped. Native logs and stack
aggregation continue to include those samples.

Suggested inputs:

- monotonic clock timestamps;
- event-loop progress marker (heartbeat/tick signal);
- process stats sampler.

## Threading Model

- **Event loop thread**
  - owns JS runtime;
  - receives safe callbacks/dispatches events.
- **Watchdog monitor thread**
  - checks elapsed time;
  - controls freeze state transitions;
  - samples RSS/CPU when emitting lifecycle events;
  - may call thread-safe `Isolate::RequestInterrupt` (no HandleScope / JS from this thread).
  - stack formatting runs later on the isolate thread inside the interrupt callback.

## Data Model for Events

Required fields:

- `ts`
- `event`
- `pid`
- `duration_ms` (when meaningful)
- `freeze_id` (correlate start/heartbeat/recovery/stack)

Recommended fields:

- `rss_mb`
- `cpu_pct`
- `threshold_ms`
- `heartbeat_ms`
- `sequence`

Optional (experimental, when `captureStack` is enabled):

- `stack_status` — `"ok"` \| `"unavailable"`
- `stack_mode` — `"interrupt"` \| `"profile"`
- `stack` — string frames; present only when `stack_status` is `"ok"`
  (on recovered: most frequent interrupt sample or hottest profile path)
- `stack_samples` — on recovered: `[{ count, stack }, ...]` sorted by count descending

## Error Handling and Safety

- Logger I/O is best-effort (for example a missing parent directory fails open without crashing).
- Invalid config fails fast at `start()` in the JS layer.
- `stop()` is idempotent; the native destructor also stops the monitor thread on addon unload.

## Packaging Architecture

Main package:

- `@js-ak/watchdog` (core detector + optional stack capture)

Binary selection:

- load matching ABI-tagged prebuild `.node` by `platform/arch` + `NODE_MODULE_VERSION`.
- Stack capture uses V8 C++ APIs; release CI ships one ABI binary per supported Node major.
  Other Node majors may need a local `npm rebuild`.

## CI/CD

Current path:

- `master` is the release branch (semantic-release + npm publish);
- `dev` is configured in `.releaserc.js` as an optional prerelease channel when that branch exists;
- release workflow builds ABI-tagged prebuilds per platform/arch × Node major, then publishes one versioned package;
- CI rebuilds the addon and runs unit/integration + smoke load tests.

## Security and Operational Notes

- Do not expose sensitive process data by default (`captureStack` is off).
- When stack capture is enabled, frames often include absolute file paths — treat logs as sensitive.
- Log format must be stable and parseable for the stable field set; experimental stack fields may evolve.
- File logging is append-only with an optional in-process size cap (`logMaxBytes`,
  one `<logFile>.1` backup). Host logrotate remains supported.
- Keep diagnostics features opt-in if they increase risk or overhead.
