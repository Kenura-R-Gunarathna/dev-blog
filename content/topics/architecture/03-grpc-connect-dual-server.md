---
title: "Serving gRPC and HTTP from One Go Server with ConnectRPC"
date: 2026-05-03
description: "How ConnectRPC lets you serve gRPC, gRPC-Web, and plain HTTP/1.1 from a single Go handler — with generated TypeScript React Query hooks, server-streaming for live data, and a native C++ client using ZMQ."
lang: multi
topic: architecture
tags: [go, grpc, architecture, api]
---

# Serving gRPC and HTTP from One Go Server with ConnectRPC

## The Problem with Standard gRPC in Browsers

gRPC is excellent for service-to-service communication. It's fast, strongly typed from a `.proto` schema, and supports bidirectional streaming. But it has a fundamental limitation: **gRPC requires HTTP/2**, and browsers don't support HTTP/2 in a way that gRPC can use directly.

The browser's `fetch` API and `XMLHttpRequest` don't expose the low-level HTTP/2 framing that gRPC needs. So a TypeScript frontend can't call a standard gRPC server.

Workarounds before ConnectRPC:
- **gRPC-Web**: a limited subset of gRPC that works over HTTP/1.1, but requires a server-side proxy (like Envoy) to translate
- **REST + JSON**: abandon gRPC's type-safety and generate a separate HTTP API
- **gRPC Transcoding**: configure HTTP annotations in the proto and use a gateway

**ConnectRPC** is a cleaner solution. It's a protocol built on top of your existing `.proto` schema that works over both HTTP/1.1 and HTTP/2, supports both Protobuf and JSON encodings, and is natively callable by browsers without any proxy.

## How ConnectRPC Works

ConnectRPC implements three protocols from the same handler:

1. **Connect protocol** — HTTP/1.1 or HTTP/2, Protobuf or JSON. Works in browsers.
2. **gRPC protocol** — Standard gRPC (HTTP/2 + Protobuf). For native clients and gRPC tools.
3. **gRPC-Web protocol** — For legacy browser compatibility.

You write one handler. ConnectRPC's multiplexer detects which protocol the client is using and routes accordingly.

```go
import "connectrpc.com/connect"
import collectorv1connect "your/proto/gen/collectorv1connect"

type CollectorServer struct {
    clickhouse *clickhouse.Conn
    redis      *redis.Client
}

// Implement the service interface — this is the same for all protocols
func (s *CollectorServer) GetCandles(
    ctx context.Context,
    req *connect.Request[collectorv1.GetCandlesRequest],
) (*connect.Response[collectorv1.GetCandlesResponse], error) {
    candles, err := s.queryCandles(ctx, req.Msg.Symbol, req.Msg.IntervalMs, req.Msg.From, req.Msg.To)
    if err != nil {
        return nil, connect.NewError(connect.CodeInternal, err)
    }
    return connect.NewResponse(&collectorv1.GetCandlesResponse{Candles: candles}), nil
}
```

```go
// Register and serve — one mux handles all three protocols
mux := http.NewServeMux()
path, handler := collectorv1connect.NewCollectorServiceHandler(&CollectorServer{})
mux.Handle(path, handler)

// Port 50051: standard gRPC (for native C++ client, grpcurl, etc.)
go http.ListenAndServe(":50051", h2c.NewHandler(mux, &http2.Server{}))

// Port 50052: Connect HTTP (for React frontend, browser clients)
go http.ListenAndServe(":50052", mux)
```

`h2c` is HTTP/2 over cleartext (no TLS). gRPC requires HTTP/2, so the gRPC port uses h2c. The Connect port (50052) serves HTTP/1.1, which browsers handle natively.

## Dual Port Architecture

```
React frontend (browser)
    → HTTP/1.1 POST to :50052
    → ConnectRPC detects Connect protocol
    → handler called
    → Response as Protobuf or JSON

C++ chart (native app)
    → gRPC over HTTP/2 to :50051
    → standard gRPC framing
    → same handler called
    → Response as Protobuf binary

grpcurl / grpc_cli (debug tools)
    → gRPC reflection to :50051
    → can call any method interactively
```

Same handler, same business logic, same response data. Only the transport layer differs.

## Server Streaming: Live Trades

Nine API methods in this service. Seven are unary (request → response). Two are server-streaming:

- `StreamTrades` — live trade feed with historical lookback
- `StreamOrderBook` — live order book updates

ConnectRPC's streaming support:

```go
func (s *CollectorServer) StreamTrades(
    ctx context.Context,
    req *connect.Request[collectorv1.StreamTradesRequest],
    stream *connect.ServerStream[collectorv1.Trade],
) error {
    // 1. Send historical lookback (last N trades from ClickHouse)
    historical, _ := s.fetchRecentTrades(ctx, req.Msg.Symbol, req.Msg.LookbackMs)
    for _, trade := range historical {
        stream.Send(trade)
    }

    // 2. Subscribe to Redis Pub/Sub for live trades
    pubsub := s.redis.Subscribe(ctx, "channel:trades:"+req.Msg.Symbol)
    defer pubsub.Close()

    for {
        select {
        case msg := <-pubsub.Channel():
            trade := parseTrade(msg.Payload)
            if err := stream.Send(trade); err != nil {
                return err  // client disconnected
            }
        case <-ctx.Done():
            return nil
        }
    }
}
```

The client receives a stream of `Trade` messages — first the historical lookback batch, then live trades as they arrive. No polling. No long-polling. A persistent connection with server-push.

In the TypeScript React client:

```typescript
import { createClient } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-web';
import { CollectorService } from './gen/collector/v1/collector_pb';

const client = createClient(CollectorService, createConnectTransport({
    baseUrl: 'http://localhost:50052',
}));

async function subscribeTrades(symbol: string) {
    const stream = client.streamTrades({ symbol, lookbackMs: 60000n });
    for await (const trade of stream) {
        // trade is fully typed — TypeScript knows every field
        updateChart(trade.price, trade.quantity, trade.isBuyerMaker);
    }
}
```

`for await...of` iterates a server-sent stream — each iteration gives you the next trade as it arrives from the server.

## The Nine API Methods

The full service:

| Method | Type | Description |
|---|---|---|
| `GetCandles` | Unary | OHLCV candles with OI/FR/LS enrichment, SLT-aligned |
| `GetFootprint` | Unary | Per-price-level buy/sell volume breakdown |
| `GetTrades` | Unary | Raw trades in a time range |
| `GetLiquidations` | Unary | Liquidation events |
| `GetPredictedLiquidations` | Unary | OI-derived liquidation density model |
| `GetOpenInterestHistory` | Unary | OI time series |
| `GetFundingRateHistory` | Unary | Funding rate time series |
| `StreamTrades` | Server-stream | Live trades with historical lookback |
| `StreamOrderBook` | Server-stream | Live top-20 bids/asks |

All defined in one `.proto` file. All served from one handler. All available to any client that speaks gRPC or Connect.

## ZMQ for the Native C++ Client

The React frontend uses ConnectRPC. The native C++ chart uses a completely different transport: **ZMQ** (ZeroMQ).

ZMQ is a lightweight messaging library that operates at the socket level — no HTTP, no headers, minimal overhead. For a desktop application on the same machine or local network as the server, it's significantly lower latency than HTTP.

The server runs ZMQ sockets in parallel with the HTTP server:

```go
// ZMQ ROUTER socket — request/reply pattern (FlatBuffers encoding)
routerSocket, _ := zmq4.NewRouter(ctx)
routerSocket.Listen("tcp://0.0.0.0:50053")

// ZMQ PUB socket — publish live trades/order book (FlatBuffers encoding)
pubSocket, _ := zmq4.NewPub(ctx)
pubSocket.Listen("tcp://0.0.0.0:50055")

// On every incoming WebSocket trade, publish to ZMQ PUB
// C++ chart subscribes and renders in real-time
pubSocket.Send(zmq4.NewMsg(serializeFlatbuffers(trade)))
```

The native chart subscribes to the PUB socket and receives FlatBuffers-encoded trades directly. Zero HTTP overhead, zero parsing overhead (FlatBuffers is zero-copy). For a 60fps render loop, this matters.

## ConnectRPC vs gRPC-Web vs REST

| | ConnectRPC | gRPC-Web | REST/JSON |
|---|---|---|---|
| Browser support | Native | Needs Envoy proxy | Native |
| Type safety | Full (from .proto) | Full (from .proto) | Manual |
| Streaming | Yes (server + bidi) | Server-stream only | SSE only |
| HTTP version | HTTP/1.1 + HTTP/2 | HTTP/1.1 | HTTP/1.1 |
| Code generation | buf (TypeScript, Go) | protoc-gen-grpc-web | Manual or OpenAPI |
| Encoding | Protobuf or JSON | Protobuf | JSON |
| Debugging | grpcurl, Postman | Limited | curl, Postman |

ConnectRPC is the cleanest option for a system where you need:
1. A browser-friendly API (Connect protocol)
2. A native client API (standard gRPC)
3. Both from one server with no proxy

The one thing ConnectRPC doesn't give you over plain gRPC: bidirectional streaming from browsers. The Connect protocol supports it, but browser HTTP/1.1 doesn't. If you need client-to-server streaming from a browser, you need either WebSockets or a gRPC-Web proxy.

## Generated TypeScript Integration

The code generation pipeline:

```bash
# Install buf
brew install bufbuild/buf/buf  # or equivalent

# Generate TypeScript stubs from proto
cd trading-ui && buf generate

# → generates:
# src/gen/collector/v1/collector_pb.ts         (message types)
# src/gen/collector/v1/collector-CollectorService_connectquery.ts  (React Query hooks)
```

The React Query hooks let you use the API like any other React Query fetch:

```typescript
import { useQuery } from '@connectrpc/connect-query';
import { getCandles } from './gen/collector/v1/collector-CollectorService_connectquery';

function ChartPanel({ symbol, intervalMs }) {
    const { data, isLoading, error } = useQuery(getCandles, {
        symbol,
        intervalMs: BigInt(intervalMs),
        from: BigInt(startMs),
        to: BigInt(endMs),
    });

    if (isLoading) return <Spinner />;
    return <CandleChart candles={data.candles} />;
}
```

`data.candles` is fully typed — TypeScript knows every field of every candle because the types were generated from the `.proto` schema. Change the proto, regenerate, TypeScript errors show you every call site that needs updating.

---

## See also

- [FlatBuffers and Protobuf in One System](./02-flatbuffers-vs-protobuf.md) — Serialization trade-offs between Protobuf and FlatBuffers
- [Redis as a Real-Time Data Pipeline](./05-redis-realtime-pipeline.md) — Pub/Sub fan-out backing `StreamTrades` and `StreamOrderBook`
- [ClickHouse for Financial Data](./08-clickhouse-financial-timeseries.md) — Analytical queries behind `GetCandles` and `GetFootprint`
