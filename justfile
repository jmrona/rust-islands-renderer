set shell := ["bash", "-cu"]

setup:
    npm --prefix islands-service install
    npm --prefix qwik-islands-service install
    npm --prefix preact-islands-service install
    npm --prefix remix-islands-service install

islands:
    npm --prefix islands-service run dev -- --host 127.0.0.1 --port 4321

islands-astro:
    npm --prefix islands-service run dev -- --host 127.0.0.1 --port 4321

islands-qwik:
    npm --prefix qwik-islands-service run dev

islands-preact:
    npm --prefix preact-islands-service run dev

islands-remix:
    npm --prefix remix-islands-service run dev

render-pod:
    cargo run -p render-pod

test:
    cargo test --workspace
    npm --prefix islands-service test
    npm --prefix qwik-islands-service test
    npm --prefix preact-islands-service test
    npm --prefix remix-islands-service test
    node --test tests/*.test.mjs

check:
    cargo check --workspace
    npm --prefix islands-service run check
    npm --prefix qwik-islands-service run check
    npm --prefix preact-islands-service run check
    npm --prefix remix-islands-service run check

bench:
    node scripts/benchmark-renderers.mjs

bench-astro:
    node scripts/benchmark-renderers.mjs --renderer=astro

bench-qwik:
    node scripts/benchmark-renderers.mjs --renderer=qwik

bench-preact:
    node scripts/benchmark-renderers.mjs --renderer=preact

bench-remix:
    node scripts/benchmark-renderers.mjs --renderer=remix

bench-stream:
    node scripts/benchmark-stream-renderers.mjs

bench-astro-stream:
    node scripts/benchmark-stream-renderers.mjs --renderer=astro

bench-qwik-stream:
    node scripts/benchmark-stream-renderers.mjs --renderer=qwik

bench-preact-stream:
    node scripts/benchmark-stream-renderers.mjs --renderer=preact

bench-remix-stream:
    node scripts/benchmark-stream-renderers.mjs --renderer=remix

splicer-wasm:
    cargo build -p html-splicer --target wasm32-unknown-unknown --release
