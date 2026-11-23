# Performance Benchmarks — Rust UI Conformance Lab

**Execution Timestamp**: `2026-11-23T07:52:24.275Z`  
**Environment**: Node `v24.22.2` / V8 `13.6.233.17-node.63` on `win32 x64` (4 CPUs, 11th Gen Intel(R) Core(TM) i3-1115G4 @ 3.00GHz)

## 1. Schema Compilation & Test Plan Validation Throughput

| Target | Samples | Ops/Sec | p50 Latency (ms) | p95 Latency (ms) | Mean (ms) |
|:---|:---:|:---:|:---:|:---:|:---:|
| **Ajv Schema Compilation** | 150 | **169.5** | 5.535 | 8.238 | 5.898 |
| Validate: `accordion.json` (4358 B) | 3000 | 754,508.2 | 0.0006 | 0.0029 | 0.0012 |
| Validate: `combobox-autocomplete.json` (4641 B) | 3000 | 417,728.4 | 0.0009 | 0.0051 | 0.0021 |
| Validate: `dialog-modal.json` (3591 B) | 3000 | 599,568.3 | 0.0014 | 0.0017 | 0.0014 |
| Validate: `menu-actions.json` (4569 B) | 3000 | 288,040.6 | 0.0019 | 0.0054 | 0.0033 |
| Validate: `tabs-automatic.json` (3473 B) | 3000 | 456,197.4 | 0.0013 | 0.0037 | 0.002 |
| Validate: `treeview-navigation.json` (4812 B) | 3000 | 361,659.3 | 0.0019 | 0.0055 | 0.0026 |
| **Batch Parse + Validate (6 plans)** | 1000 | **80,500.9 plans/s** | 0.068 | 0.138 | 0.074 |
| **Invalid Plan Rejection** | 2000 | 1,124,922.7 | 0.0007 | 0.001 | 0.0008 |

## 2. Dynamic Sequential Focus Discovery Benchmark

Dynamic sequential focus traversal evaluated across three synthetic DOM structures using real browser evaluation:

| Scenario | Total DOM Nodes | Candidate Nodes | Focusable Elements | p50 (ms) | p95 (ms) | Mean (ms) | Traversals/Sec |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Small Dialog DOM (~25 nodes)** | 23 | 6 | 6 | 0 | 0.1 | 0.023 | **42,553.2** |
| **Medium Form DOM (~200 nodes)** | 134 | 71 | 52 | 0.1 | 0.2 | 0.132 | **7,561.4** |
| **Deeply Nested DOM (~800 nodes, depth 8)** | 1206 | 436 | 220 | 0.9 | 1.1 | 0.901 | **1,110.2** |

## 3. Rust WASM Fixture Initialization & Handshake Latency

Measured against native Rust WebAssembly applications listening on local ports (Leptos `:8081`, Dioxus `:8082`, Yew `:8083`):

| Framework | Port | Cold TTR (ms) | Cold WASM Init (ms) | Warm TTR p50 (ms) | Warm TTR p95 (ms) | Warm WASM Init p50 (ms) |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|
| **Leptos 0.7** | `8081` | 114.09 | 54.09 | 33.811 | 60.142 | 15.811 |
| **Dioxus 0.6** | `8082` | 157.1 | 95.1 | 48.988 | 51.778 | 19.988 |
| **Yew 0.21** | `8083` | 101.71 | 48.71 | 27.087 | 29.518 | 12.414 |

## 4. APG Interaction Step Replay Latency

| Framework | Interaction Step | Samples | p50 Latency (ms) | p95 Latency (ms) | Mean Latency (ms) |
|:---|:---|:---:|:---:|:---:|:---:|
| **Leptos 0.7** | `dialog-open-and-focus` | 5 | 37.017 | 49.823 | 39.627 |
| **Leptos 0.7** | `dialog-tab-trap` | 5 | 3.235 | 14.822 | 5.519 |
| **Leptos 0.7** | `dialog-escape-restore` | 5 | 6.172 | 6.744 | 6.035 |
| **Leptos 0.7** | `tabs-roving-arrow-right` | 5 | 3.237 | 5.456 | 3.655 |
| **Leptos 0.7** | `tabs-wrap-arrow-left` | 5 | 4.694 | 7.191 | 5.276 |
| **Dioxus 0.6** | `dialog-open-and-focus` | 5 | 39.441 | 40.476 | 39.437 |
| **Dioxus 0.6** | `dialog-tab-trap` | 5 | 2.946 | 6.494 | 3.631 |
| **Dioxus 0.6** | `dialog-escape-restore` | 5 | 6.026 | 7.724 | 6.316 |
| **Dioxus 0.6** | `tabs-roving-arrow-right` | 5 | 3.342 | 4.523 | 3.601 |
| **Dioxus 0.6** | `tabs-wrap-arrow-left` | 5 | 5.181 | 6.179 | 5.508 |
| **Yew 0.21** | `dialog-open-and-focus` | 5 | 40.493 | 42.838 | 38.437 |
| **Yew 0.21** | `dialog-tab-trap` | 5 | 2.77 | 6.177 | 3.361 |
| **Yew 0.21** | `dialog-escape-restore` | 5 | 5.21 | 7.248 | 5.656 |
| **Yew 0.21** | `tabs-roving-arrow-right` | 5 | 3.115 | 3.989 | 3.252 |
| **Yew 0.21** | `tabs-wrap-arrow-left` | 5 | 4.671 | 5.49 | 4.843 |

> **Methodology**: Throughput and latency metrics derive directly from high-resolution microsecond timers (`performance.now()`) across real Playwright Chromium browser executions and Ajv validator compilation loops. Zero arithmetic mock numbers.
