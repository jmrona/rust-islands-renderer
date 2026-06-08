use axum::{
    body::Body,
    extract::{Query, State},
    http::{HeaderMap, HeaderValue, StatusCode},
    response::{Html, IntoResponse, Response},
    routing::get,
    Router,
};
use futures::{future::join_all, StreamExt};
use html_escape::{encode_double_quoted_attribute, encode_text};
use html_splicer::{splice_html, IslandReplacement};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{env, net::SocketAddr, time::Instant};
use tokio::net::TcpListener;

#[derive(Clone)]
struct AppState {
    client: Client,
    astro_islands_service_url: String,
    qwik_islands_service_url: String,
    preact_islands_service_url: String,
    remix_islands_service_url: String,
}

#[derive(Debug, Deserialize)]
struct RenderQuery {
    diagnostics: Option<String>,
    renderer: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Renderer {
    Astro,
    Qwik,
    Preact,
    Remix,
}

impl Renderer {
    fn as_str(self) -> &'static str {
        match self {
            Renderer::Astro => "astro",
            Renderer::Qwik => "qwik",
            Renderer::Preact => "preact",
            Renderer::Remix => "remix",
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct IslandDescriptor {
    island_id: String,
    component: String,
    strategy: IslandStrategy,
    hydration: HydrationStrategy,
    props: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum IslandStrategy {
    Server,
    Client,
    Hydrated,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
enum HydrationStrategy {
    None,
    Visible,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderContext {
    route: String,
    locale: String,
    brand: String,
    segments: Vec<String>,
    traceparent: String,
}

#[derive(Debug, Serialize)]
struct IslandRenderRequest {
    island: IslandDescriptor,
    context: RenderContext,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct IslandRenderResponse {
    island_id: String,
    html: String,
    diagnostics: Vec<String>,
}

struct ResolvedIsland {
    replacement: IslandReplacement,
    timing: IslandTiming,
    diagnostics: Vec<String>,
}

struct IslandTiming {
    id: String,
    duration_ms: u128,
}

#[tokio::main]
async fn main() {
    let port = env::var("RENDER_POD_PORT").unwrap_or_else(|_| "3000".to_string());
    let astro_islands_service_url = env::var("ASTRO_ISLANDS_SERVICE_URL")
        .or_else(|_| env::var("ISLANDS_SERVICE_URL"))
        .unwrap_or_else(|_| "http://localhost:4321".to_string());
    let qwik_islands_service_url = env::var("QWIK_ISLANDS_SERVICE_URL")
        .unwrap_or_else(|_| "http://localhost:4322".to_string());
    let preact_islands_service_url = env::var("PREACT_ISLANDS_SERVICE_URL")
        .unwrap_or_else(|_| "http://localhost:4323".to_string());
    let remix_islands_service_url = env::var("REMIX_ISLANDS_SERVICE_URL")
        .unwrap_or_else(|_| "http://localhost:4324".to_string());

    let state = AppState {
        client: Client::new(),
        astro_islands_service_url,
        qwik_islands_service_url,
        preact_islands_service_url,
        remix_islands_service_url,
    };

    let app = Router::new()
        .route("/render", get(render))
        .route("/render-stream", get(render_stream))
        .with_state(state);
    let address: SocketAddr = format!("127.0.0.1:{port}")
        .parse()
        .expect("render pod bind address parses");
    let listener = TcpListener::bind(address)
        .await
        .expect("render pod binds to configured port");

    println!("render pod listening on http://{address}/render");
    axum::serve(listener, app)
        .await
        .expect("render pod serves HTTP");
}

async fn render_stream(
    State(state): State<AppState>,
    Query(query): Query<RenderQuery>,
) -> Result<Response, (StatusCode, String)> {
    let renderer = selected_renderer(&query).map_err(|error| (StatusCode::BAD_REQUEST, error))?;
    let request = IslandRenderRequest {
        island: streaming_feed_island(),
        context: demo_context(),
    };
    let service_url = service_url(&state, renderer);
    let url = format!("{}/render-island-stream", service_url.trim_end_matches('/'));
    let upstream = state
        .client
        .post(url)
        .json(&request)
        .send()
        .await
        .map_err(|error| {
            (
                StatusCode::BAD_GATEWAY,
                format!("{} stream request failed: {error}", renderer.as_str()),
            )
        })?;

    let status = upstream.status();

    if !status.is_success() {
        let body = upstream
            .text()
            .await
            .unwrap_or_else(|_| "<unreadable body>".to_string());
        return Ok((status, body).into_response());
    }

    let content_type = upstream
        .headers()
        .get("content-type")
        .and_then(|value| value.to_str().ok())
        .unwrap_or("text/html; charset=utf-8")
        .to_string();
    let stream = upstream.bytes_stream().map(|chunk| {
        chunk.map_err(|error| std::io::Error::new(std::io::ErrorKind::Other, error))
    });

    Response::builder()
        .status(status)
        .header("content-type", content_type)
        .header("x-renderer", renderer.as_str())
        .body(Body::from_stream(stream))
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("stream response build failed: {error}"),
            )
        })
}

async fn render(
    State(state): State<AppState>,
    Query(query): Query<RenderQuery>,
) -> Result<Response, (StatusCode, String)> {
    let total_start = Instant::now();
    let renderer = selected_renderer(&query).map_err(|error| (StatusCode::BAD_REQUEST, error))?;
    let context = demo_context();
    let islands = demo_islands();
    let shell = render_shell(&islands);

    let resolved = join_all(
        islands
            .iter()
            .cloned()
            .map(|island| resolve_island(&state, renderer, island, context.clone())),
    )
    .await;

    let replacements = resolved
        .iter()
        .map(|island| island.replacement.clone())
        .collect::<Vec<_>>();

    let splice_start = Instant::now();
    let mut final_html = splice_html(&shell, &replacements).map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("splicer failed: {error}"),
        )
    })?;
    let splice_duration_ms = splice_start.elapsed().as_millis();

    let diagnostics = resolved
        .iter()
        .flat_map(|island| island.diagnostics.clone())
        .collect::<Vec<_>>();

    if diagnostics_enabled(&query) {
        final_html.push_str(&render_diagnostics(
            &resolved,
            splice_duration_ms,
            &diagnostics,
        ));
    }

    let total_duration_ms = total_start.elapsed().as_millis();
    let headers = timing_headers(
        renderer,
        &resolved,
        total_duration_ms,
        splice_duration_ms,
        &diagnostics,
    );

    Ok((headers, Html(final_html)).into_response())
}

fn selected_renderer(query: &RenderQuery) -> Result<Renderer, String> {
    match query.renderer.as_deref().unwrap_or("astro") {
        "astro" => Ok(Renderer::Astro),
        "qwik" => Ok(Renderer::Qwik),
        "preact" => Ok(Renderer::Preact),
        "remix" => Ok(Renderer::Remix),
        value => Err(format!(
            "invalid renderer '{value}'; allowed values are 'astro', 'qwik', 'preact', and 'remix'"
        )),
    }
}

fn diagnostics_enabled(query: &RenderQuery) -> bool {
    query
        .diagnostics
        .as_deref()
        .map(|value| matches!(value, "1" | "true" | "yes" | "on"))
        .unwrap_or(false)
}

async fn resolve_island(
    state: &AppState,
    renderer: Renderer,
    island: IslandDescriptor,
    context: RenderContext,
) -> ResolvedIsland {
    let start = Instant::now();

    let (html, diagnostics) = match island.strategy {
        IslandStrategy::Client => (
            render_client_placeholder(&island, None),
            vec![format!("{} resolved locally as CLIENT", island.island_id)],
        ),
        IslandStrategy::Server | IslandStrategy::Hydrated => {
            render_with_island_service(state, renderer, &island, context)
                .await
                .unwrap_or_else(|error| degraded_replacement(&island, &error))
        }
    };

    ResolvedIsland {
        replacement: IslandReplacement {
            id: island.island_id.clone(),
            html,
        },
        timing: IslandTiming {
            id: island.island_id,
            duration_ms: start.elapsed().as_millis(),
        },
        diagnostics,
    }
}

async fn render_with_island_service(
    state: &AppState,
    renderer: Renderer,
    island: &IslandDescriptor,
    context: RenderContext,
) -> Result<(String, Vec<String>), String> {
    let request = IslandRenderRequest {
        island: island.clone(),
        context,
    };

    let service_url = service_url(state, renderer);
    let url = format!("{}/render-island", service_url.trim_end_matches('/'));
    let response = state
        .client
        .post(url)
        .json(&request)
        .send()
        .await
        .map_err(|error| format!("{} request failed: {error}", renderer.as_str()))?;

    if !response.status().is_success() {
        let status = response.status();
        let body = response
            .text()
            .await
            .unwrap_or_else(|_| "<unreadable body>".to_string());
        return Err(format!("{} returned {status}: {body}", renderer.as_str()));
    }

    let body = response
        .json::<IslandRenderResponse>()
        .await
        .map_err(|error| format!("{} response decode failed: {error}", renderer.as_str()))?;

    if body.island_id != island.island_id {
        return Err(format!(
            "{} returned island id {} for request {}",
            renderer.as_str(),
            body.island_id,
            island.island_id
        ));
    }

    Ok((body.html, body.diagnostics))
}

fn service_url(state: &AppState, renderer: Renderer) -> &str {
    match renderer {
        Renderer::Astro => &state.astro_islands_service_url,
        Renderer::Qwik => &state.qwik_islands_service_url,
        Renderer::Preact => &state.preact_islands_service_url,
        Renderer::Remix => &state.remix_islands_service_url,
    }
}

fn degraded_replacement(island: &IslandDescriptor, error: &str) -> (String, Vec<String>) {
    let diagnostic = format!("{} degraded: {}", island.island_id, error);

    match island.strategy {
        IslandStrategy::Hydrated => (
            render_client_placeholder(island, Some(error)),
            vec![
                diagnostic,
                format!("{} fell back to CLIENT", island.island_id),
            ],
        ),
        IslandStrategy::Server => (
            format!(
                r#"<section class="vp-fallback" data-vp-island-root="{}"><strong>{}</strong><p>{}</p></section>"#,
                encode_double_quoted_attribute(&island.island_id),
                encode_text("Server island fallback"),
                encode_text(error),
            ),
            vec![diagnostic],
        ),
        IslandStrategy::Client => (
            render_client_placeholder(island, Some(error)),
            vec![diagnostic],
        ),
    }
}

fn render_client_placeholder(island: &IslandDescriptor, diagnostic: Option<&str>) -> String {
    let name = island
        .props
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("Ada");
    let diagnostic_attr = diagnostic
        .map(|value| {
            format!(
                r#" data-diagnostic="{}""#,
                encode_double_quoted_attribute(value)
            )
        })
        .unwrap_or_default();
    let greeting = format!("Hello, {name}");
    let script_id =
        serde_json::to_string(&island.island_id).unwrap_or_else(|_| "\"clientGreeting\"".to_string());
    let script_greeting =
        serde_json::to_string(&greeting).unwrap_or_else(|_| "\"Hello, Ada\"".to_string());

    format!(
        r#"<section class="vp-client-greeting" data-vp-client-greeting="{}" data-client-greeting-name="{}"{}>
  <span>Client island</span>
  <p data-client-greeting-output>{}</p>
</section>
<style data-vp-client-greeting-style>
  .vp-client-greeting {{ border: 1px solid #f59e0b; border-radius: 16px; margin: 24px 0; padding: 20px; }}
  .vp-client-greeting span {{ color: #b45309; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }}
  .vp-client-greeting p {{ font-size: 1.25rem; margin: 4px 0 0; }}
</style>
<script type="module" data-vp-client-greeting-script="{}">
(() => {{
  const root = document.querySelector('[data-vp-client-greeting=' + {} + ']')
  if (!root || root.getAttribute('data-client-greeting-bound') === 'true') return
  root.setAttribute('data-client-greeting-bound', 'true')
  const output = root.querySelector('[data-client-greeting-output]')
  const greeting = {}
  if (output) output.textContent = greeting
}})()
</script>"#,
        encode_double_quoted_attribute(&island.island_id),
        encode_double_quoted_attribute(name),
        diagnostic_attr,
        encode_text(&greeting),
        encode_double_quoted_attribute(&island.island_id),
        script_id,
        script_greeting,
    )
}

fn demo_context() -> RenderContext {
    RenderContext {
        route: "/demo".to_string(),
        locale: "en".to_string(),
        brand: "vanilla".to_string(),
        segments: vec!["anonymous".to_string(), "launch-preview".to_string()],
        traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-00".to_string(),
    }
}

fn demo_islands() -> Vec<IslandDescriptor> {
    vec![
        IslandDescriptor {
            island_id: "hero".to_string(),
            component: "HeroBanner".to_string(),
            strategy: IslandStrategy::Server,
            hydration: HydrationStrategy::None,
            props: json!({
                "eyebrow": "Rust shell + shared island",
                "title": "Server-rendered content from shared Hero",
            }),
        },
        IslandDescriptor {
            island_id: "clientGreeting".to_string(),
            component: "ClientGreeting".to_string(),
            strategy: IslandStrategy::Client,
            hydration: HydrationStrategy::None,
            props: json!({ "name": "Ada" }),
        },
        IslandDescriptor {
            island_id: "counter".to_string(),
            component: "Counter".to_string(),
            strategy: IslandStrategy::Hydrated,
            hydration: HydrationStrategy::Visible,
            props: json!({
                "initialCount": 0,
                "label": "Counter",
            }),
        },
    ]
}

fn streaming_feed_island() -> IslandDescriptor {
    IslandDescriptor {
        island_id: "streamingFeed".to_string(),
        component: "StreamingFeed".to_string(),
        strategy: IslandStrategy::Server,
        hydration: HydrationStrategy::None,
        props: json!({
            "islandId": "streamingFeed",
            "title": "Streaming SSR feed",
            "items": ["Shell ready", "First streamed item", "Second streamed item"],
            "delayMs": 25,
        }),
    }
}

fn render_shell(islands: &[IslandDescriptor]) -> String {
    let markers = islands
        .iter()
        .map(|island| format!(r#"      <vp-island id="{}"></vp-island>"#, island.island_id))
        .collect::<Vec<_>>()
        .join("\n");

    format!(
        r#"<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Render Pod Astro MVP</title>
    <style>
      body {{ font-family: Inter, ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 32px; color: #0f172a; }}
      main {{ margin: 0 auto; max-width: 960px; }}
      .vp-fallback {{ border: 1px solid #ef4444; border-radius: 16px; margin: 24px 0; padding: 20px; background: #fef2f2; }}
      .vp-diagnostics {{ background: #020617; border-radius: 16px; color: #e2e8f0; margin: 32px auto; max-width: 960px; padding: 20px; }}
      .vp-diagnostics code {{ color: #93c5fd; }}
    </style>
  </head>
  <body>
    <main>
      <p>Shell generated by Rust. Islands resolved by strategy.</p>
{markers}
    </main>
  </body>
</html>"#,
    )
}

fn render_diagnostics(
    resolved: &[ResolvedIsland],
    splice_duration_ms: u128,
    diagnostics: &[String],
) -> String {
    let timings = resolved
        .iter()
        .map(|island| {
            format!(
                "<li><code>{}</code>: {}ms</li>",
                island.timing.id, island.timing.duration_ms
            )
        })
        .collect::<Vec<_>>()
        .join("");
    let diagnostics = diagnostics
        .iter()
        .map(|diagnostic| format!("<li>{}</li>", encode_text(diagnostic)))
        .collect::<Vec<_>>()
        .join("");

    format!(
        r#"<section class="vp-diagnostics"><h2>Render diagnostics</h2><h3>Island timings</h3><ul>{timings}</ul><p>Splice: {splice_duration_ms}ms</p><h3>Notes</h3><ul>{diagnostics}</ul></section>"#,
    )
}

fn timing_headers(
    renderer: Renderer,
    resolved: &[ResolvedIsland],
    total_duration_ms: u128,
    splice_duration_ms: u128,
    diagnostics: &[String],
) -> HeaderMap {
    let mut headers = HeaderMap::new();
    let island_timings = resolved
        .iter()
        .map(|island| format!("{}={}ms", island.timing.id, island.timing.duration_ms))
        .collect::<Vec<_>>()
        .join(";");
    let diagnostics_header = diagnostics.join(" | ");

    insert_header(&mut headers, "x-renderer", renderer.as_str());
    insert_header(
        &mut headers,
        "x-render-duration-ms",
        &total_duration_ms.to_string(),
    );
    insert_header(
        &mut headers,
        "x-splice-duration-ms",
        &splice_duration_ms.to_string(),
    );
    insert_header(&mut headers, "x-island-timings", &island_timings);
    insert_header(&mut headers, "x-render-diagnostics", &diagnostics_header);

    headers
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_astro_renderer() {
        let query = RenderQuery {
            diagnostics: None,
            renderer: None,
        };

        assert_eq!(selected_renderer(&query), Ok(Renderer::Astro));
    }

    #[test]
    fn accepts_qwik_renderer() {
        let query = RenderQuery {
            diagnostics: None,
            renderer: Some("qwik".to_string()),
        };

        assert_eq!(selected_renderer(&query), Ok(Renderer::Qwik));
    }

    #[test]
    fn accepts_preact_renderer() {
        let query = RenderQuery {
            diagnostics: None,
            renderer: Some("preact".to_string()),
        };

        assert_eq!(selected_renderer(&query), Ok(Renderer::Preact));
    }

    #[test]
    fn accepts_remix_renderer() {
        let query = RenderQuery {
            diagnostics: None,
            renderer: Some("remix".to_string()),
        };

        assert_eq!(selected_renderer(&query), Ok(Renderer::Remix));
    }

    #[test]
    fn rejects_unknown_renderer() {
        let query = RenderQuery {
            diagnostics: None,
            renderer: Some("react".to_string()),
        };

        assert_eq!(
            selected_renderer(&query),
            Err(
                "invalid renderer 'react'; allowed values are 'astro', 'qwik', 'preact', and 'remix'"
                    .to_string()
            )
        );
    }

    #[test]
    fn includes_counter_as_hydrated_demo_island() {
        let islands = demo_islands();
        let counter = islands
            .iter()
            .find(|island| island.island_id == "counter")
            .expect("counter island exists");

        assert_eq!(counter.component, "Counter");
        assert!(matches!(counter.strategy, IslandStrategy::Hydrated));
        assert!(matches!(counter.hydration, HydrationStrategy::Visible));
        assert_eq!(counter.props["initialCount"], 0);
        assert_eq!(counter.props["label"], "Counter");
    }

    #[test]
    fn demo_islands_cover_server_client_and_hydrated_lifecycles() {
        let islands = demo_islands();
        let ids = islands
            .iter()
            .map(|island| island.island_id.as_str())
            .collect::<Vec<_>>();

        assert_eq!(ids, vec!["hero", "clientGreeting", "counter"]);
        assert!(matches!(islands[0].strategy, IslandStrategy::Server));
        assert!(matches!(islands[1].strategy, IslandStrategy::Client));
        assert!(matches!(islands[2].strategy, IslandStrategy::Hydrated));
    }

    #[test]
    fn streaming_feed_is_server_only() {
        let island = streaming_feed_island();

        assert_eq!(island.island_id, "streamingFeed");
        assert_eq!(island.component, "StreamingFeed");
        assert!(matches!(island.strategy, IslandStrategy::Server));
        assert!(matches!(island.hydration, HydrationStrategy::None));
        assert_eq!(island.props["delayMs"], 25);
    }
}

fn insert_header(headers: &mut HeaderMap, name: &'static str, value: &str) {
    if let Ok(header_value) = HeaderValue::from_str(value) {
        headers.insert(name, header_value);
    }
}
