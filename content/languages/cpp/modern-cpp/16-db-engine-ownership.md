---
title: "Database engine ownership pattern"
date: 2026-11-24
description: "How production C++ engines like DuckDB combine std::unique_ptr, RAII, and std::lock_guard to transfer query results safely with zero leaks."
tags: [cpp, modern-cpp, raii, unique-ptr, ownership]
lang: cpp
topic: modern-cpp
---

# Database engine ownership pattern

Production C++ database engines — like DuckDB, ClickHouse, and modern SQLite wrappers — manage two distinct lifetimes: a long-lived **database connection** owned by the engine, and short-lived **query results** handed back to callers. Modern C++ encodes this ownership directly in the type system using `std::unique_ptr`, RAII, and `std::lock_guard`.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>std::unique_ptr&lt;<i>Resource</i>&gt; <i>member</i>;</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>std::unique_ptr&lt;<i>Result</i>&gt; <i>execute</i>( ... ) { return std::make_unique&lt;<i>Result</i>&gt;( ... ); }</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>std::lock_guard&lt;std::mutex&gt; <i>lock</i>(<i>mutex</i>);</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **`std::unique_ptr<Resource>`** *(1)* — expresses exclusive ownership of a long-lived member (such as a `Connection`) so the engine needs no manual destructor.
- **Returning `std::unique_ptr<Result>`** *(2)* — transfers exclusive ownership of a query result to the caller; the caller cannot accidentally forget to free it.
- **`std::lock_guard<std::mutex>`** *(3)* — acquires the mutex on construction and guarantees unlock on scope exit, even if an exception is thrown.

---

## Explanation

With raw pointers, ownership is only a comment in the documentation: the engine must write a manual destructor to `delete conn`, and every caller of `executeQuery()` must remember to `delete res` on every return path. One early return or exception leaks memory; deleting twice crashes.

In the DuckDB-style RAII architecture, ownership boundaries are enforced by the compiler:

```text
┌──────────────────────────────────────────────┐
│  DuckDBLikeEngine                            │
│  ├── std::unique_ptr<Connection> conn        │ <── Engine owns Connection
│  └── std::mutex db_mutex                     │
└──────────────────────┬───────────────────────┘
                       │ executeQuery(sql)
                       ▼
┌──────────────────────────────────────────────┐
│  std::unique_ptr<QueryResult> result         │ <── Ownership transferred to caller
│  └── std::vector<std::string> rows           │
└──────────────────────────────────────────────┘
                       │
                       ▼ Caller leaves scope { }
                Freed automatically!
```

1. **No tracking list in the engine** — the engine hands exclusive ownership of each `QueryResult` to the caller and forgets about it.
2. **Deterministic cleanup** — the instant the caller finishes iterating rows and leaves the `{}` block, the result buffer is freed.
3. **Rule of Zero on the engine** — because `std::unique_ptr<Connection>` cleans itself up, `DuckDBLikeEngine` does not need a custom destructor.
4. **Exception-safe locking** — `std::lock_guard<std::mutex>` guarantees the mutex is released no matter how `executeQuery` exits.

---

## Examples

### 1. The old way: raw pointers and fragile contracts

With raw pointers, the engine must write a manual destructor for `Connection*`, and `executeQuery()` returns a raw `QueryResult*` that the caller *must* remember to `delete`:

<CppRun>

```cpp
#include <fmt/core.h>
#include <string>
#include <utility>
#include <vector>

static int active_connections = 0;
static int active_results = 0;

struct QueryResult {
    std::string sql;
    std::vector<std::string> rows;

    QueryResult(std::string q, std::vector<std::string> r)
        : sql(std::move(q)), rows(std::move(r)) { ++active_results; }
    ~QueryResult() { --active_results; }
};

struct Connection {
    std::string id;
    explicit Connection(std::string name) : id(std::move(name)) { ++active_connections; }
    ~Connection() { --active_connections; }
};

struct RawDBEngine {
    Connection* conn;

    RawDBEngine() : conn(new Connection("raw_conn_01")) {}
    ~RawDBEngine() { delete conn; } // Manual cleanup required

    // Caller must remember to delete the returned pointer!
    QueryResult* executeQuery(const std::string& sql) {
        return new QueryResult(sql, {"row_1: Alice", "row_2: Bob"});
    }
};

int main() {
    {
        RawDBEngine engine;
        QueryResult* res = engine.executeQuery("SELECT * FROM users;");
        fmt::print("during query -> connections = {}, results = {}\n",
                   active_connections, active_results);

        delete res; // Forget this line (or return early) and it leaks!
        fmt::print("after delete -> connections = {}, results = {}\n",
                   active_connections, active_results);
    }
    fmt::print("after engine -> connections = {}, results = {}\n",
               active_connections, active_results);
}
```

</CppRun>

Output:

```text
during query -> connections = 1, results = 1
after delete -> connections = 1, results = 0
after engine -> connections = 0, results = 0
```

### 2. The modern DuckDB-style pattern: `std::unique_ptr` ownership transfer

Notice there is no manual `delete`, no custom destructor on `DuckDBLikeEngine`, and `std::lock_guard` releases the mutex automatically when `executeQuery` returns:

<CppRun>

```cpp
#include <fmt/core.h>
#include <memory>
#include <mutex>
#include <string>
#include <utility>
#include <vector>

static int active_connections = 0;
static int active_results = 0;

struct QueryResult {
    std::string sql;
    std::vector<std::string> rows;

    QueryResult(std::string q, std::vector<std::string> r)
        : sql(std::move(q)), rows(std::move(r)) { ++active_results; }
    ~QueryResult() { --active_results; }
};

struct Connection {
    std::string id;
    explicit Connection(std::string name) : id(std::move(name)) { ++active_connections; }
    ~Connection() { --active_connections; }

    std::unique_ptr<QueryResult> query(const std::string& sql) {
        std::vector<std::string> rows = {"row_1: Alice", "row_2: Bob", "row_3: Charlie"};
        return std::make_unique<QueryResult>(sql, std::move(rows));
    }
};

class DuckDBLikeEngine {
    std::string db_path;
    std::unique_ptr<Connection> conn;
    mutable std::mutex db_mutex;

public:
    explicit DuckDBLikeEngine(std::string path)
        : db_path(std::move(path)),
          conn(std::make_unique<Connection>("duck_conn_01")) {}

    // No destructor needed — `conn` closes automatically when the engine dies.

    std::unique_ptr<QueryResult> executeQuery(const std::string& sql) {
        std::lock_guard<std::mutex> lock(db_mutex); // Thread-safe, auto-unlocked on return
        return conn->query(sql);                    // Ownership moves to the caller
    }
};

int main() {
    {
        DuckDBLikeEngine engine("analytics.duckdb");
        fmt::print("engine open   -> connections = {}, results = {}\n",
                   active_connections, active_results);

        {
            std::unique_ptr<QueryResult> result = engine.executeQuery("SELECT * FROM users;");
            fmt::print("inside query  -> connections = {}, results = {}\n",
                       active_connections, active_results);

            for (const auto& row : result->rows) {
                fmt::print("  {}\n", row);
            }
        } // `result` leaves scope -> QueryResult freed immediately

        fmt::print("query done    -> connections = {}, results = {}\n",
                   active_connections, active_results);
    } // `engine` leaves scope -> Connection closed immediately

    fmt::print("engine closed -> connections = {}, results = {}\n",
               active_connections, active_results);
}
```

</CppRun>

Output:

```text
engine open   -> connections = 1, results = 0
inside query  -> connections = 1, results = 1
  row_1: Alice
  row_2: Bob
  row_3: Charlie
query done    -> connections = 1, results = 0
engine closed -> connections = 0, results = 0
```

---

## Notes & gotchas

- **A `std::mutex` member makes the class non-movable:** Because `DuckDBLikeEngine` holds a `std::mutex` directly, the engine itself cannot be copied or moved. If you need a movable engine handle, wrap the engine state in a `std::unique_ptr` (Pimpl pattern).
- **Avoid `std::shared_ptr` unless ownership is truly shared:** `std::unique_ptr` has zero reference-counting overhead and makes the single owner obvious at compile time.
- **Check for `nullptr` if a query can fail, or return `std::expected`:** Returning a nullable `std::unique_ptr` works, but in C++23 `std::expected<std::unique_ptr<QueryResult>, DbError>` lets you return rich error details alongside ownership.

---

## See also

- [Smart pointers and RAII](/languages/cpp/modern-cpp/12-smart-pointers-and-raii) — deep dive into `std::unique_ptr` and `std::shared_ptr`
- [Copy, move, and Rule of Zero](/languages/cpp/basics/classes/05-copy-move-and-rule-of-zero) — why delegating cleanup to RAII members avoids custom destructors
- [Move semantics and `std::move`](/languages/cpp/modern-cpp/17-move-semantics) — how `std::unique_ptr` transfers ownership in `O(1)`

## Official reference

- [cppreference: `std::unique_ptr`](https://en.cppreference.com/w/cpp/memory/unique_ptr)
- [cppreference: `std::make_unique`](https://en.cppreference.com/w/cpp/memory/unique_ptr/make_unique)
- [cppreference: `std::lock_guard`](https://en.cppreference.com/w/cpp/thread/lock_guard)
