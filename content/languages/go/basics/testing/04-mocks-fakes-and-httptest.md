---
title: "Mocks, fakes and httptest"
date: 2026-12-02
description: "Isolating Go code under test with small interfaces and hand-written fakes, and testing HTTP handlers and clients with httptest.NewRecorder and httptest.NewServer."
tags: [go, basics, testing]
lang: go
topic: fundamentals
---

# Mocks, fakes and `httptest`

Unit tests shouldn't need a real database or a live API. In Go you isolate dependencies by having your code depend on a **small interface**, then passing a hand-written **fake** in tests. For HTTP, the standard `net/http/httptest` package gives you an in-memory response recorder for handlers and a real local server for clients — no mocking framework required.

---

## Syntax

<div class="syntax-box">
  <div class="syntax-row">
    <code>type <i>Store</i> interface { Temp(city string) (float64, error) }</code>
    <span class="syntax-num">(1)</span>
  </div>
  <div class="syntax-row">
    <code>req := httptest.NewRequest(<i>method</i>, <i>target</i>, <i>body</i>); rec := httptest.NewRecorder()</code>
    <span class="syntax-num">(2)</span>
  </div>
  <div class="syntax-row">
    <code>srv := httptest.NewServer(<i>handler</i>); defer srv.Close()</code>
    <span class="syntax-num">(3)</span>
  </div>
</div>

- **(1)** — the dependency, expressed as the smallest interface your code needs. Production code passes the real implementation; tests pass a fake.
- **(2)** — build a request without a network and a `ResponseRecorder` that captures status (`rec.Code`), headers and body. Call your handler directly with them.
- **(3)** — starts a real HTTP server on a random `127.0.0.1` port. Point your client at `srv.URL`; `srv.Client()` returns a client configured for it (including TLS for `NewTLSServer`).

---

## Explanation

- **Fake vs mock:** a *fake* is a working, simplified implementation (an in-memory map instead of Postgres). A *mock* records calls and asserts on them. In Go, a fake struct with a call counter usually covers both — and stays readable.
- **Define the interface where it's consumed.** The `weather` package declares `Store` with just the one method it calls, so the fake is three lines long.
- **`NewRecorder` vs `NewServer`:** use the recorder to test a **handler** in isolation (fast, no sockets). Use the server to test **client** code that makes real HTTP calls — you control exactly what the "remote API" returns.
- Generated mocks (`go.uber.org/mock`, `mockery`) exist for large interfaces, but if you need one, the interface is often too big.

---

## Examples

The code under test (`weather.go`):

```go
package weather

import (
	"encoding/json"
	"fmt"
	"net/http"
)

// Store is the small interface the service depends on.
type Store interface {
	Temp(city string) (float64, error)
}

type Service struct{ Store Store }

func (s *Service) Report(city string) (string, error) {
	t, err := s.Store.Temp(city)
	if err != nil {
		return "", fmt.Errorf("report %s: %w", city, err)
	}
	return fmt.Sprintf("%s: %.1f°C", city, t), nil
}

// Handler serves GET /temp?city=X as JSON.
func (s *Service) Handler(w http.ResponseWriter, r *http.Request) {
	city := r.URL.Query().Get("city")
	t, err := s.Store.Temp(city)
	if err != nil {
		http.Error(w, err.Error(), http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{"city": city, "temp": t})
}

// FetchStatus calls an external API and returns its status code.
func FetchStatus(client *http.Client, url string) (int, error) {
	resp, err := client.Get(url)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	return resp.StatusCode, nil
}
```

All three tests below live in `weather_test.go`.

### 1. A hand-written fake

```go
// fakeStore is an in-memory Store for tests.
type fakeStore struct {
	temps map[string]float64
	calls int
}

func (f *fakeStore) Temp(city string) (float64, error) {
	f.calls++
	t, ok := f.temps[city]
	if !ok {
		return 0, errors.New("unknown city")
	}
	return t, nil
}

func TestReport(t *testing.T) {
	fake := &fakeStore{temps: map[string]float64{"Oslo": -3.5}}
	svc := &Service{Store: fake}

	got, err := svc.Report("Oslo")
	if err != nil {
		t.Fatal(err)
	}
	if want := "Oslo: -3.5°C"; got != want {
		t.Errorf("Report = %q; want %q", got, want)
	}
	if _, err := svc.Report("Atlantis"); err == nil {
		t.Error("expected error for unknown city")
	}
	if fake.calls != 2 { // mock-style assertion on interactions
		t.Errorf("store called %d times; want 2", fake.calls)
	}
}
```

### 2. Testing a handler with `NewRecorder`

```go
func TestHandler(t *testing.T) {
	svc := &Service{Store: &fakeStore{temps: map[string]float64{"Lima": 19}}}

	req := httptest.NewRequest(http.MethodGet, "/temp?city=Lima", nil)
	rec := httptest.NewRecorder()
	svc.Handler(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d; want 200", rec.Code)
	}
	if got, want := rec.Body.String(), `{"city":"Lima","temp":19}`+"\n"; got != want {
		t.Errorf("body = %q; want %q", got, want)
	}
	t.Logf("Content-Type: %s", rec.Header().Get("Content-Type"))
}
```

### 3. Testing a client with `NewServer`

```go
func TestFetchStatus(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/health" {
			http.NotFound(w, r)
			return
		}
		w.WriteHeader(http.StatusTeapot)
	}))
	defer srv.Close()

	code, err := FetchStatus(srv.Client(), srv.URL+"/health")
	if err != nil {
		t.Fatal(err)
	}
	if code != http.StatusTeapot {
		t.Errorf("status = %d; want %d", code, http.StatusTeapot)
	}
}
```

Output of `go test -v -count=1`:

```text
=== RUN   TestReport
--- PASS: TestReport (0.00s)
=== RUN   TestHandler
    weather_test.go:57: Content-Type: application/json
--- PASS: TestHandler (0.00s)
=== RUN   TestFetchStatus
--- PASS: TestFetchStatus (0.00s)
PASS
ok  	example.com/weather	0.702s
```

---

## Notes / Pitfalls

- **`json.Encoder` adds a trailing newline** — that's why the expected body ends in `"\n"`. For JSON, decoding the body and comparing structs is often more robust than comparing strings.
- **Always `defer srv.Close()`** (or `t.Cleanup(srv.Close)`), otherwise the server's goroutines leak across tests.
- **Don't fake what you don't own too deeply.** Faking `*sql.DB` method-by-method is brittle; wrap it in your own small `Store` interface and fake that instead.
- **Inject time and randomness too.** A `now func() time.Time` field makes time-dependent code testable without sleeping.
- **Compile-time check your fake:** `var _ Store = (*fakeStore)(nil)` catches signature drift early.

---

## See also

- [Interfaces](../types/02-interfaces) — implicit satisfaction makes fakes cheap
- [Helpers, testdata and golden files](./03-helpers-testdata-and-golden-files)
- [Benchmarks, fuzzing and coverage](./05-benchmarks-fuzzing-and-coverage)

Next: [Benchmarks, fuzzing and coverage](./05-benchmarks-fuzzing-and-coverage)
