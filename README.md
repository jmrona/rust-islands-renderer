# Render Pod + Astro Islands MVP

Standalone MVP for the compute-area workflow, now with Astro, Qwik, Preact, and Remix renderer comparison:

1. Rust owns route resolution, page model assembly, shell HTML, and timing.
2. The shell contains controlled `<vp-island id="..."></vp-island>` markers.
3. Rust calls an Astro, Qwik, Preact, or Remix islands service for `SERVER` and `HYDRATED` islands.
4. Rust creates `CLIENT` island placeholders locally.
5. A Rust HTML splicer replaces markers with resolved fragments. The same crate can be built to WASM.

The runnable MVP uses JSON over HTTP so you can inspect requests with `curl`. The source-of-truth contract shape is documented in `proto/islands.proto`; a production version would send the same messages as `application/x-protobuf` over HTTP, not gRPC.

## Structure

```text
render-pod-astro-mvp/
  proto/islands.proto              # Contract shape
  html-splicer/                    # Rust library + WASM export
  islands-service/                 # Astro endpoint rendering islands
  qwik-islands-service/            # Qwik endpoint rendering equivalent islands
  preact-islands-service/          # Preact endpoint rendering equivalent islands
  remix-islands-service/           # Remix-backed endpoint rendering equivalent islands
  render-pod/                      # Rust HTTP server orchestrating render
  scripts/benchmark-renderers.mjs  # Local renderer comparison
  scripts/benchmark-stream-renderers.mjs # Local streaming renderer comparison
  examples/shell.html              # Example shell shape
  package.json                     # npm-first local commands
  justfile                         # Optional just aliases
```

## Ports

| Service | Port | URL |
| --- | --- | --- |
| Rust render pod | `3000` | `http://localhost:3000/render` |
| Astro islands service | `4321` | `http://localhost:4321/render-island` |
| Qwik islands service | `4322` | `http://localhost:4322/render-island` |
| Preact islands service | `4323` | `http://localhost:4323/render-island` |
| Remix islands service | `4324` | `http://localhost:4324/render-island` |

The render pod reads `ASTRO_ISLANDS_SERVICE_URL`, `QWIK_ISLANDS_SERVICE_URL`, `PREACT_ISLANDS_SERVICE_URL`, and `REMIX_ISLANDS_SERVICE_URL`. The legacy `ISLANDS_SERVICE_URL` still works as the Astro fallback.

## Run It

Install dependencies:

```sh
npm run setup
```

Start the Astro islands service:

```sh
npm run islands:astro
```

In another terminal, start the Qwik islands service:

```sh
npm run islands:qwik
```

In another terminal, start the Preact islands service:

```sh
npm run islands:preact
```

In another terminal, start the Remix islands service:

```sh
npm run islands:remix
```

In another terminal, start the Rust render pod:

```sh
npm run render-pod
```

Render the page:

```sh
curl -i 'http://localhost:3000/render?renderer=astro&diagnostics=1'
curl -i 'http://localhost:3000/render?renderer=qwik&diagnostics=1'
curl -i 'http://localhost:3000/render?renderer=preact&diagnostics=1'
curl -i 'http://localhost:3000/render?renderer=remix&diagnostics=1'
```

Render the streaming SSR example:

```sh
curl -i 'http://localhost:3000/render-stream?renderer=astro'
curl -i 'http://localhost:3000/render-stream?renderer=qwik'
curl -i 'http://localhost:3000/render-stream?renderer=preact'
curl -i 'http://localhost:3000/render-stream?renderer=remix'
```

You should see final HTML with:

- A shared server-rendered `HeroBanner` island from the selected renderer.
- A shared client-only `ClientGreeting` island generated locally by Rust.
- A hydrated `Counter` island with inline click behaviour.
- Timing headers such as `x-renderer`, `x-render-duration-ms`, and `x-island-timings`.

## Timing

The render pod measures:

- total render duration
- each island resolution duration
- splicing duration

Look at the response headers:

```text
x-render-duration-ms: 42
x-splice-duration-ms: 1
x-island-timings: hero=21ms;clientGreeting=0ms;counter=18ms
```

Use `?diagnostics=1` to append a development diagnostics block to the returned HTML.

## Compare Renderers

Start the render pod and each islands service in separate terminals:

```sh
npm run islands:astro
npm run islands:qwik
npm run islands:preact
npm run islands:remix
npm run render-pod
```

Then run the benchmark:

```sh
npm run bench
```

Single renderer runs are also available:

```sh
npm run bench:astro
npm run bench:qwik
npm run bench:preact
npm run bench:remix
```

Repeat a renderer benchmark and average each reported value across runs:

```sh
npm run bench:astro:repeat -- --runs=5
npm run bench:qwik:repeat -- --runs=5
npm run bench:preact:repeat -- --runs=5
npm run bench:remix:repeat -- --runs=5
```

The repeat command also accepts request and warmup flags:

```sh
npm run bench:astro:repeat -- --runs=5 --requests=20 --warmups=3
```

Control request counts with flags or environment variables:

```sh
node scripts/benchmark-renderers.mjs --requests=50 --warmups=5
BENCH_REQUESTS=50 BENCH_WARMUPS=5 npm run bench
```

The benchmark reports observed HTTP latency, render timing headers, splice timing, per-island timings, response byte size, and error count. These are local dev-mode timings for comparison only, not production benchmark results.

The hero and counter islands are intentionally rendered by shared renderer-neutral functions in `shared/islands/`. Astro, Qwik, Preact, and Remix all return the exact same shared fragments so the comparison is not skewed by different component styles. The client-only greeting island is generated locally by Rust using the same shared output contract.

These are shared-island service-boundary benchmarks. They compare the render pod calling different renderer services through the same island contract; they do not claim native framework component rendering parity, full Astro `<astro-island>` output, or full Remix route/loaders/actions behaviour.

## Streaming Benchmark

The streaming path is separate from the normal island benchmark:

- `GET /render` uses the buffered JSON island contract and Rust splicing.
- `GET /render-stream` proxies a streamed `StreamingFeed` response from the selected renderer service.
- Renderer services expose `POST /render-island-stream` for the streaming contract.
- `StreamingFeed` is SERVER-only and emits a shell chunk, three delayed item chunks, and a completion chunk.

Run the streaming benchmark for all renderers:

```sh
npm run bench:stream
```

Single renderer streaming runs are also available:

```sh
npm run bench:astro:stream
npm run bench:qwik:stream
npm run bench:preact:stream
npm run bench:remix:stream
```

The streaming benchmark reports request counts, errors, observed time to response headers, time to first body chunk, marker arrival offsets, complete body time, chunk count, and response byte size.

This first streaming benchmark uses a deterministic shared streaming helper in `shared/islands/streaming-feed.mjs`. It validates the transport path and benchmark metrics; it is not a definitive comparison of each framework's native SSR streaming API.

## Failure Demo

Stop the Astro service and call the render pod again:

```sh
curl 'http://localhost:3000/render?diagnostics=1'
```

The render pod still returns degraded HTML:

- `SERVER` islands get visible fallback blocks.
- `HYDRATED` islands fall back to client-only placeholders.
- Diagnostics show which islands degraded and how long they took.

## Verify

```sh
npm test
npm run check
```

## WASM Splicer

The splicer is used natively by the Rust render pod. To build the same logic as WASM:

```sh
npm run splicer-wasm
```

This requires the `wasm32-unknown-unknown` target:

```sh
rustup target add wasm32-unknown-unknown
```

The MVP keeps the WASM boundary deliberately small: `splice_islands_wasm(shell, replacements_json)`.

## Marker Grammar

The splicer supports only controlled markers generated by the render pod:

```html
<vp-island id="hero"></vp-island>
```

It fails on duplicate markers, missing replacements, and unused replacements. This is intentional so render bugs are visible.

## Optional just Commands

If you have `just` installed, the `justfile` provides aliases for the npm commands:

```sh
just setup
just islands
just islands-astro
just islands-qwik
just islands-preact
just islands-remix
just render-pod
just bench-stream
just bench-astro-stream
just bench-qwik-stream
just bench-preact-stream
just bench-remix-stream
just test
just check
```

`just` is optional. The supported baseline workflow is npm.
