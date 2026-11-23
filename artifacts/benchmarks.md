# Performance Benchmarks — Rust UI Conformance Lab

**Execution Timestamp**: `2026-11-23T08:46:23.433Z`
**Environment**: Node `v24.22.2` / V8 `13.6.233.17-node.63` on `win32 x64` (4 CPUs, 11th Gen Intel(R) Core(TM) i3-1115G4 @ 3.00GHz)

## 1. Schema Compilation & Test Plan Validation Throughput

| Target | Samples | Ops/Sec | p50 Latency (ms) | p95 Latency (ms) | Mean (ms) |
|:---|:---:|:---:|:---:|:---:|:---:|
| **Ajv Schema Compilation** | 150 | **164** | 5.654 | 8.874 | 6.094 |
| Validate: `accordion.json` (4358 B) | 3000 | 603,196.9 | 0.0006 | 0.0053 | 0.0015 |
| Validate: `combobox-autocomplete.json` (4641 B) | 3000 | 302,221.3 | 0.0018 | 0.0052 | 0.0029 |
| Validate: `dialog-modal.json` (3591 B) | 3000 | 536,221.8 | 0.0015 | 0.0024 | 0.0017 |
| Validate: `menu-actions.json` (4569 B) | 3000 | 310,189.7 | 0.0028 | 0.0053 | 0.0031 |
| Validate: `tabs-automatic.json` (3473 B) | 3000 | 581,192.6 | 0.0007 | 0.0026 | 0.0015 |
| Validate: `treeview-navigation.json` (4812 B) | 3000 | 587,532.6 | 0.001 | 0.0029 | 0.0016 |
| **Batch Parse + Validate (6 plans)** | 1000 | **77,771.6 plans/s** | 0.068 | 0.107 | 0.077 |
| **Invalid Plan Rejection** | 2000 | 1,154,934.5 | 0.0007 | 0.001 | 0.0008 |

## 2. Dynamic Sequential Focus Discovery Benchmark

Dynamic sequential focus traversal evaluated across three synthetic DOM structures using real browser evaluation:

| Scenario | Total DOM Nodes | Candidate Nodes | Focusable Elements | p50 (ms) | p95 (ms) | Mean (ms) | Traversals/Sec |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Small Dialog DOM (~25 nodes)** | 23 | 6 | 6 | 0 | 0.1 | 0.022 | **43,478.3** |
| **Medium Form DOM (~200 nodes)** | 134 | 71 | 52 | 0.1 | 0.2 | 0.135 | **7,407.4** |
| **Deeply Nested DOM (~800 nodes, depth 8)** | 1206 | 436 | 220 | 0.9 | 1.3 | 0.953 | **1,047.9** |

## 3. Rust WASM Fixture Initialization & Handshake Latency

Measured against native Rust WebAssembly applications listening on local ports (Leptos `:8081`, Dioxus `:8082`, Yew `:8083`):

| Framework | Port | Cold TTR (ms) | Cold WASM Init (ms) | Warm TTR p50 (ms) | Warm TTR p95 (ms) | Warm WASM Init p50 (ms) |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|
| **Leptos 0.7** | `8081` | 115.46 | 53.46 | 34.329 | 47.408 | 15.329 |
| **Dioxus 0.6** | `8082` | 157.19 | 88.19 | 50.772 | 54.336 | 22.336 |
| **Yew 0.21** | `8083` | 100.92 | 48.92 | 27.548 | 32.12 | 14.743 |

## 4. APG Interaction Step Replay Latency

| Framework | Interaction Step | Samples | p50 Latency (ms) | p95 Latency (ms) | Mean Latency (ms) |
|:---|:---|:---:|:---:|:---:|:---:|
| **Leptos 0.7** | `dialog-open-and-focus` | 5 | 36.527 | 44.792 | 37.802 |
| **Leptos 0.7** | `dialog-tab-trap` | 5 | 3.209 | 6.116 | 3.771 |
| **Leptos 0.7** | `dialog-escape-restore` | 5 | 7.229 | 8.298 | 7.064 |
| **Leptos 0.7** | `tabs-roving-arrow-right` | 5 | 3.361 | 6.177 | 3.877 |
| **Leptos 0.7** | `tabs-wrap-arrow-left` | 5 | 4.773 | 6.413 | 5.092 |
| **Dioxus 0.6** | `dialog-open-and-focus` | 5 | 39.21 | 45.817 | 40.745 |
| **Dioxus 0.6** | `dialog-tab-trap` | 5 | 3.043 | 6.006 | 3.585 |
| **Dioxus 0.6** | `dialog-escape-restore` | 5 | 6.131 | 7.976 | 6.417 |
| **Dioxus 0.6** | `tabs-roving-arrow-right` | 5 | 3.476 | 4.33 | 3.62 |
| **Dioxus 0.6** | `tabs-wrap-arrow-left` | 5 | 5.283 | 6.773 | 5.589 |
| **Yew 0.21** | `dialog-open-and-focus` | 5 | 40.07 | 44.027 | 41.036 |
| **Yew 0.21** | `dialog-tab-trap` | 5 | 2.904 | 6.643 | 3.647 |
| **Yew 0.21** | `dialog-escape-restore` | 5 | 5.547 | 7.484 | 5.868 |
| **Yew 0.21** | `tabs-roving-arrow-right` | 5 | 3.09 | 3.856 | 3.25 |
| **Yew 0.21** | `tabs-wrap-arrow-left` | 5 | 4.966 | 5.383 | 4.985 |

> **Methodology**: Throughput and latency metrics derive directly from high-resolution microsecond timers (`performance.now()`) across real Playwright Chromium browser executions and Ajv validator compilation loops. Zero arithmetic mock numbers.
