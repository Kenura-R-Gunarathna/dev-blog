# Personal Dev Blog & Engineering Notes

One clean place to keep what I've learned, what I've built, and how everything works — written in plain, readable Markdown across all the languages I use.

---

## How it’s organized

- **`languages/`** — Language syntax, standard libraries, and library guides *(folders are added only as posts are written)*.
- **`topics/`** — Cross-language concepts, trade-offs, and comparisons that apply everywhere.
- **`projects/`** — Architecture notes, build logs, and docs for my own projects.

Every post includes `lang`, `topic`, and `tags` in its YAML frontmatter so posts across different languages stay linked together:

```yaml
---
title: "My post title"
date: 2026-11-24
lang: python
topic: logging
tags: [python, logging]
---
```

---

## Browse by Language

### C++ (`languages/cpp/`)
| Series | Posts | What it covers |
|---|---|---|
| [basics/](languages/cpp/basics/) | 42 | Control flow & init, data types, conventions, functions & overloading, classes & unions, loops, exceptions, memory & allocators, and templates |
| [modern-cpp/](languages/cpp/modern-cpp/) | 28 | C++20 & C++23 side-by-side: concepts, ranges, coroutines, `jthread`, `expected`, `mdspan`, flat containers, modules, and more |
| [stdlib/](languages/cpp/stdlib/) | 19 | Standard Library: Numerics (`<cmath>`, `<random>`, `<linalg>`, `<simd>`), `<chrono>`, I/O & `<filesystem>`, and Concurrency (`<thread>`, `<atomic>`, `<mutex>`, `<future>`, RCU/hazard pointers) |
| [string/](languages/cpp/string/) | 6 | Basics, searching, editing, converting, `std::string_view`, splitting |
| [vector/](languages/cpp/vector/) | 6 | Access, capacity vs size, algorithms, 2D vectors, pitfalls |
| [fmt/](languages/cpp/fmt/) | 9 | Containers, numbers/precision, time/durations, pointers, custom types |
| [json/](languages/cpp/json/) | 10 | `nlohmann/json`: parsing, iterating, custom types, pointer/patch, pitfalls |
| [CLI11/](languages/cpp/CLI11/) | 6 | Flags, positionals, validators, subcommands, config/env, pitfalls |
| [spdlog/](languages/cpp/spdlog/) | 10 | Everyday C++ logging: levels, patterns, sinks, rotation, async, backtrace, pitfalls |
| [quill/](languages/cpp/quill/) | 8 | Low-latency async logging: frontend/backend, codecs, backtrace, threads, pitfalls |
| [zstd/](languages/cpp/zstd/) | 6 | Compression levels, reusable contexts, streaming, dictionaries, pitfalls |
| [graphics-wasm/](languages/cpp/graphics-wasm/) | 2 | WebAssembly, Emscripten, WebGPU, and Dear ImGui + Vulkan |

### Go (`languages/go/`)
| Series | Posts | What it covers |
|---|---|---|
| [basics/](languages/go/basics/) | 1 | Idiomatic Go error handling (`errors.Is`, `errors.As`, wrapping) |
| [bubbletea/](languages/go/bubbletea/) | 1 | Multi-screen terminal UIs in Go with Bubbletea |

*(New language folders — `python/`, `rust/`, `typescript/` — will be added here as posts are written.)*

---

## Browse by Topic

- **Build Systems & C++ Tooling:**
  - [Build Systems Hub](/topics/build-systems/) — CMake + Ninja, C++ auto-discovery (`vcpkg`, `Conan`, `xmake`, `IWYU`, `Gazelle`), Bazel monorepos, Make & Taskfiles
- **Architecture & Data Engineering:**
  - [Monorepo Guide](topics/architecture/01-monorepo-guide.md), [FlatBuffers vs Protobuf](topics/architecture/02-flatbuffers-vs-protobuf.md), [gRPC + Connect](topics/architecture/03-grpc-connect-dual-server.md), [Schema Codegen](topics/architecture/04-schema-driven-codegen.md), [Redis Pipeline](topics/architecture/05-redis-realtime-pipeline.md), [WebSocket/S3/REST](topics/architecture/06-websocket-s3-rest-collection.md), [Self-Healing Pipelines](topics/architecture/07-self-healing-pipelines.md), [ClickHouse Time-Series](topics/architecture/08-clickhouse-financial-timeseries.md)
- **DevOps & Workflow:**
  - [Docker & GitHub CI/CD](topics/devops/01-docker-cicd-github.md), [Git & `gh` CLI Productivity](topics/devops/02-git-gh-productivity.md)
- **Logging:**
  - [Choosing a logging library across languages](topics/logging/choosing-a-logger.md) *(C++, Go, Rust, Python, JS/TS)*
  - C++ deep dives: [spdlog](languages/cpp/spdlog/01-first-log.md) · [Quill](languages/cpp/quill/01-first-log.md)

---

## Projects

- **[StreamForgeDB](projects/streamforgedb/index.md)** (10 posts) — Multi-model C++23 storage engine internals, WAL/manifest durability, SFQL, columnar/KV/graph engines, and benchmarks.

---

## Quick CMake Snippets (C++ Logging)

```cmake
include(FetchContent)

# spdlog
FetchContent_Declare(spdlog GIT_REPOSITORY https://github.com/gabime/spdlog.git GIT_TAG v1.15.0)
FetchContent_MakeAvailable(spdlog)
target_link_libraries(my_app PRIVATE spdlog::spdlog)

# Quill
FetchContent_Declare(quill GIT_REPOSITORY https://github.com/odygrd/quill.git GIT_TAG v7.5.0)
FetchContent_MakeAvailable(quill)
target_link_libraries(my_app PRIVATE quill::quill)
```
