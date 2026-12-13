## [1.5.2](https://github.com/JS-AK/watchdog/compare/v1.5.1...v1.5.2) (2026-12-13)


### Bug Fixes

* **events:** isolate queued callbacks across restarts and preserve source bytes ([5a5069b](https://github.com/JS-AK/watchdog/commit/5a5069bb0190e20cb484833dce94bcbbe527b865))
* **logging:** reject null bytes in log paths before rotation ([8141210](https://github.com/JS-AK/watchdog/commit/81412102c7273192c955d9af7e9781e8f789aead))
* **stack:** rank later interrupt samples and merge truncated profile paths ([96da355](https://github.com/JS-AK/watchdog/commit/96da3550cd56966ca5b746d91926941e816d5688))

## [1.5.1](https://github.com/JS-AK/watchdog/compare/v1.5.0...v1.5.1) (2026-12-10)


### Bug Fixes

* **config:** normalize freeze thresholds below 50 ms ([7024d61](https://github.com/JS-AK/watchdog/commit/7024d6189089bca7dee28f6f3afc7bb3f84f1c4f))
* **profile:** preserve samples when stop overlaps recovery ([2861330](https://github.com/JS-AK/watchdog/commit/28613307dceffc4e8af4063657f26fd217556713))
* **runtime:** clean up watchdog resources and preserve recovery events ([64beff1](https://github.com/JS-AK/watchdog/commit/64beff17fbcb7441776af8f1c5ea1c0e0ec6d7b1))

# [1.5.0](https://github.com/JS-AK/watchdog/compare/v1.4.2...v1.5.0) (2026-07-30)


### Features

* add captureStack profile mode via CpuProfiler ([d163152](https://github.com/JS-AK/watchdog/commit/d163152678a62eda0320a18206bf5e6952faf27d))
* aggregate interrupt stack samples per freeze ([e749264](https://github.com/JS-AK/watchdog/commit/e749264c8ae3ee2d01adc439d9b496e192fb78a5))

## [1.4.2](https://github.com/JS-AK/watchdog/compare/v1.4.1...v1.4.2) (2026-07-27)


### Bug Fixes

* include event loop lag keywords for npm search ([3cec6d5](https://github.com/JS-AK/watchdog/commit/3cec6d5731c35f9b27eec2ff20e9b556e7a06a87))

## [1.4.1](https://github.com/JS-AK/watchdog/compare/v1.4.0...v1.4.1) (2026-07-23)


### Bug Fixes

* tag linux prebuilds by libc and ship musl builds ([7334aa3](https://github.com/JS-AK/watchdog/commit/7334aa3fd0971c06f0537f86b263e991a2cd7fd0))

# [1.4.0](https://github.com/JS-AK/watchdog/compare/v1.3.0...v1.4.0) (2026-07-23)


### Features

* add log size rotation and soften heartbeat flush ([0a957dc](https://github.com/JS-AK/watchdog/commit/0a957dc25b7ec9833b1b61cb30bfce708121b982))

# [1.3.0](https://github.com/JS-AK/watchdog/compare/v1.2.5...v1.3.0) (2026-07-23)


### Features

* add fixed lib and optional source markers ([fd66dce](https://github.com/JS-AK/watchdog/commit/fd66dce14c916e5f06cdc8c8698422943aedb049))

## [1.2.5](https://github.com/JS-AK/watchdog/compare/v1.2.4...v1.2.5) (2026-07-23)


### Bug Fixes

* skip heartbeat JS bridge and harden native emit path ([88329df](https://github.com/JS-AK/watchdog/commit/88329dfbfbef63bb62bd34f2b6a06410ddb2ab92))

## [1.2.4](https://github.com/JS-AK/watchdog/compare/v1.2.3...v1.2.4) (2026-07-22)


### Bug Fixes

* build prebuilds with --no-napi for Node 22/24/26 ([cd0b970](https://github.com/JS-AK/watchdog/commit/cd0b97000c150921a74b30f06c5717bd8408f7cb))
* **test:** widen freeze window so heartbeat is reliable ([718d7a5](https://github.com/JS-AK/watchdog/commit/718d7a51ef2050b118de90c17e9868c47e8e1614))

## [1.2.3](https://github.com/JS-AK/watchdog/compare/v1.2.2...v1.2.3) (2026-07-22)


### Bug Fixes

* align stack capture prebuilds with runtime Node ([f260e30](https://github.com/JS-AK/watchdog/commit/f260e3048e623e185a50e9311db864f4a9f5fb65))

## [1.2.2](https://github.com/JS-AK/watchdog/compare/v1.2.1...v1.2.2) (2026-07-22)


### Bug Fixes

* guard captureStack against Node/V8 ABI mismatch ([0403c2b](https://github.com/JS-AK/watchdog/commit/0403c2baaaff5bbbed7b884b67467f63fc15282e))

## [1.2.1](https://github.com/JS-AK/watchdog/compare/v1.2.0...v1.2.1) (2026-07-22)


### Bug Fixes

* do not emit via N-API from V8 stack interrupt ([bdeeb8d](https://github.com/JS-AK/watchdog/commit/bdeeb8d71a8f84e828b18a72c93f6d168acde346))
* **test:** run node test files serially ([a8c3b43](https://github.com/JS-AK/watchdog/commit/a8c3b43387fe79107150c30c173ec45755805aea))

# [1.2.0](https://github.com/JS-AK/watchdog/compare/v1.1.2...v1.2.0) (2026-07-22)


### Bug Fixes

* build native addon with C++20 for Node 24 V8 ([cd495f9](https://github.com/JS-AK/watchdog/commit/cd495f91585a46564a54f050a312931574d8462b))


### Features

* add opt-in V8 interrupt stack capture ([4303762](https://github.com/JS-AK/watchdog/commit/4303762a8933eda7b61295d035eb7575fdf158a0))
* add opt-in V8 interrupt stack capture ([0437e58](https://github.com/JS-AK/watchdog/commit/0437e58e846bcfa3093fba0a9874306768dc02f6))

## [1.1.2](https://github.com/JS-AK/watchdog/compare/v1.1.1...v1.1.2) (2026-07-22)


### Bug Fixes

* harden native start/stop lifecycle ([7786ef3](https://github.com/JS-AK/watchdog/commit/7786ef3413615fa7cc5e0ff651f8cddf4af62176))

## [1.1.1](https://github.com/JS-AK/watchdog/compare/v1.1.0...v1.1.1) (2026-07-22)


### Bug Fixes

* align v1 contract with implementation ([6b4d429](https://github.com/JS-AK/watchdog/commit/6b4d4297caea35378fd7e82c7be6886cdb1c578d))

# [1.1.0](https://github.com/JS-AK/watchdog/compare/v1.0.0...v1.1.0) (2026-07-22)


### Features

* add native event-loop freeze detector ([fd7cea5](https://github.com/JS-AK/watchdog/commit/fd7cea57ea220217ec71957056942d939b0dde65))

# 1.0.0 (2026-07-22)


### Features

* add JS API stub without native core ([d80dc65](https://github.com/JS-AK/watchdog/commit/d80dc65cb0526d31acde938f0799a3ff622c177a))
