use axum::{
    extract::{Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use moviebox_tui::providers::models::{CatalogItem, ProviderError, ProviderKind, Release};
use moviebox_tui::providers::ReleaseProvider;
use moviebox_tui::service::MovieBoxService;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::Arc;
use tower_http::cors::{Any, CorsLayer};

pub struct AppState {
    pub service: Arc<MovieBoxService>,
    pub http_client: reqwest::Client,
}

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub engine: &'static str,
    pub port: u16,
    pub providers: Vec<ProviderStatus>,
}

#[derive(Serialize)]
pub struct ProviderStatus {
    pub name: &'static str,
    pub label: &'static str,
    pub status: &'static str,
}

#[derive(Deserialize)]
pub struct SearchQuery {
    pub q: String,
    pub provider: Option<String>,
    pub r#type: Option<String>,
    pub page: Option<usize>,
}

#[derive(Serialize)]
pub struct SearchResponse {
    pub query: String,
    pub provider: String,
    pub total: usize,
    pub results: Vec<SearchItemOutput>,
}

#[derive(Serialize)]
pub struct SearchItemOutput {
    pub id: String,
    pub provider: String,
    pub title: String,
    pub media_type: String,
    pub year: Option<String>,
    pub poster_url: Option<String>,
    pub season_count: Option<usize>,
    pub provider_label: String,
}

#[derive(Serialize)]
pub struct DetailsResponse {
    pub id: String,
    pub provider: String,
    pub title: String,
    pub media_type: String,
    pub year: Option<String>,
    pub description: Option<String>,
    pub tagline: Option<String>,
    pub imdb_rating: Option<String>,
    pub director: Option<String>,
    pub stars: Option<String>,
    pub poster_url: Option<String>,
    pub duration: Option<String>,
    pub genres: Vec<String>,
    pub seasons: Vec<SeasonOutput>,
    pub dubs: Vec<DubOutput>,
}

#[derive(Serialize)]
pub struct SeasonOutput {
    pub season_number: usize,
    pub episodes: Vec<EpisodeOutput>,
}

#[derive(Serialize)]
pub struct EpisodeOutput {
    pub episode_number: usize,
    pub title: Option<String>,
    pub overview: Option<String>,
}

#[derive(Serialize)]
pub struct DubOutput {
    pub id: String,
    pub language: String,
    pub label: String,
}

#[derive(Deserialize)]
pub struct StreamsQuery {
    pub season: Option<usize>,
    pub episode: Option<usize>,
    pub lang: Option<String>,
}

#[derive(Serialize)]
pub struct StreamsResponse {
    pub id: String,
    pub provider: String,
    pub season: usize,
    pub episode: usize,
    pub total_streams: usize,
    pub streams: Vec<StreamOptionOutput>,
    pub subtitles: Vec<SubtitleOptionOutput>,
}

#[derive(Serialize)]
pub struct StreamOptionOutput {
    pub quality: String,
    pub resolution: String,
    pub codec: String,
    pub size_bytes: Option<u64>,
    pub language: Option<String>,
    pub url: String,
    pub direct_url: String,
    pub source_label: String,
}

#[derive(Serialize)]
pub struct SubtitleOptionOutput {
    pub language: String,
    pub label: String,
    pub url: String,
    pub format: &'static str,
}

#[derive(Deserialize)]
pub struct ProxyStreamQuery {
    pub url: String,
}

#[derive(Deserialize)]
pub struct ProxySubtitleQuery {
    pub url: String,
}

#[derive(Deserialize)]
pub struct CatalogFeedQuery {
    pub page: Option<usize>,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,media_engine=debug".into()),
        )
        .init();

    let service = Arc::new(MovieBoxService::new());
    let http_client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .unwrap_or_default();

    let state = Arc::new(AppState {
        service,
        http_client,
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/api/engine/health", get(health_handler))
        .route("/api/engine/search", get(search_handler))
        .route("/api/engine/details/{provider}/{id}", get(details_handler))
        .route("/api/engine/streams/{provider}/{id}", get(streams_handler))
        .route("/api/engine/proxy/stream", get(proxy_stream_handler))
        .route("/api/engine/proxy/subtitle", get(proxy_subtitle_handler))
        .route("/api/engine/home", get(home_handler))
        .route("/api/engine/catalog/latest", get(catalog_latest_handler))
        .route("/api/engine/catalog/popular", get(catalog_popular_handler))
        .layer(cors)
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8787));
    tracing::info!("Media Engine (MovieBox-TUI Axum Native) listening on http://127.0.0.1:8787");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener on port 8787");

    axum::serve(listener, app)
        .await
        .expect("Failed to run Axum server");
}

async fn health_handler() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "healthy",
        engine: "MovieBox-TUI Axum Native",
        port: 8787,
        providers: vec![
            ProviderStatus {
                name: "moviebox",
                label: "MovieBox",
                status: "active",
            },
            ProviderStatus {
                name: "fourkhdhub",
                label: "4KHDHub",
                status: "active",
            },
            ProviderStatus {
                name: "dramachi",
                label: "Dramachi",
                status: "active",
            },
            ProviderStatus {
                name: "addons",
                label: "Addons",
                status: "active",
            },
        ],
    })
}

fn parse_provider(p: &str) -> ProviderKind {
    match p.to_lowercase().as_str() {
        "fourkhdhub" | "4khdhub" => ProviderKind::FourKHdHub,
        "dramachi" => ProviderKind::Dramachi,
        "bdix_circleftp" => ProviderKind::BdixCircleFtp,
        "bdix_dhakaflix" => ProviderKind::BdixDhakaFlix,
        _ => ProviderKind::MovieBox,
    }
}

async fn search_handler(
    State(state): State<Arc<AppState>>,
    Query(params): Query<SearchQuery>,
) -> Json<SearchResponse> {
    let query_str = params.q.trim();
    let provider_str = params.provider.as_deref().unwrap_or("auto");
    let page = params.page.unwrap_or(1);

    if query_str.is_empty() {
        return Json(SearchResponse {
            query: "".into(),
            provider: provider_str.into(),
            total: 0,
            results: Vec::new(),
        });
    }

    let mut all_items: Vec<CatalogItem> = Vec::new();

    if provider_str == "auto" {
        // Multi-provider query: MovieBox + FourKHdHub + Dramachi concurrently
        let mb_fut = state
            .service
            .search_typed(ProviderKind::MovieBox, query_str, page);
        let fk_fut = state
            .service
            .search_typed(ProviderKind::FourKHdHub, query_str, page);
        let dm_fut = state
            .service
            .search_typed(ProviderKind::Dramachi, query_str, page);

        let (mb_res, fk_res, dm_res) = tokio::join!(mb_fut, fk_fut, dm_fut);
        if let Ok(items) = mb_res {
            all_items.extend(items);
        }
        if let Ok(items) = fk_res {
            all_items.extend(items);
        }
        if let Ok(items) = dm_res {
            all_items.extend(items);
        }
    } else {
        let pk = parse_provider(provider_str);
        if let Ok(items) = state.service.search_typed(pk, query_str, page).await {
            all_items.extend(items);
        }
    }

    let results = all_items
        .into_iter()
        .map(|item| SearchItemOutput {
            id: item.id.value,
            provider: item.id.provider.cache_key().into(),
            title: item.title,
            media_type: match item.media_type {
                moviebox_tui::providers::models::MediaType::Series => "series".into(),
                moviebox_tui::providers::models::MediaType::Movie => "movie".into(),
            },
            year: item.year,
            poster_url: item.poster_url,
            season_count: item.season_count,
            provider_label: item.id.provider.label().into(),
        })
        .collect::<Vec<_>>();

    let total = results.len();

    Json(SearchResponse {
        query: query_str.into(),
        provider: provider_str.into(),
        total,
        results,
    })
}

async fn details_handler(
    State(state): State<Arc<AppState>>,
    Path((provider_param, id_param)): Path<(String, String)>,
) -> Result<Json<DetailsResponse>, StatusCode> {
    let pk = parse_provider(&provider_param);
    let details = state
        .service
        .details_typed(pk, &id_param)
        .await
        .map_err(|e| {
            tracing::warn!("details_typed failed for {provider_param}/{id_param}: {e}");
            StatusCode::NOT_FOUND
        })?;

    let seasons = details
        .seasons
        .into_iter()
        .map(|s| SeasonOutput {
            season_number: s.number,
            episodes: s
                .episodes
                .into_iter()
                .map(|e| EpisodeOutput {
                    episode_number: e.number,
                    title: e.title,
                    overview: e.overview,
                })
                .collect(),
        })
        .collect();

    let dubs = details
        .dubs
        .into_iter()
        .map(|d| DubOutput {
            id: d.subject_id,
            language: d.language,
            label: d.label,
        })
        .collect();

    Ok(Json(DetailsResponse {
        id: details.id.value,
        provider: details.id.provider.cache_key().into(),
        title: details.title,
        media_type: match details.media_type {
            moviebox_tui::providers::models::MediaType::Series => "series".into(),
            moviebox_tui::providers::models::MediaType::Movie => "movie".into(),
        },
        year: details.year,
        description: details.description,
        tagline: details.tagline,
        imdb_rating: details.imdb_rating,
        director: details.director,
        stars: details.stars,
        poster_url: details.poster_url,
        duration: details.duration,
        genres: details.genres,
        seasons,
        dubs,
    }))
}

async fn streams_handler(
    State(state): State<Arc<AppState>>,
    Path((provider_param, id_param)): Path<(String, String)>,
    Query(query): Query<StreamsQuery>,
) -> Result<Json<StreamsResponse>, StatusCode> {
    let pk = parse_provider(&provider_param);
    let season = query.season.unwrap_or(0);
    let episode = query.episode.unwrap_or(0);

    // Resolve releases according to provider
    let releases_res: Result<Vec<Release>, ProviderError> = match pk {
        ProviderKind::MovieBox => {
            state.service.client.episode_streams(&id_param, season, episode).await
        }
        ProviderKind::FourKHdHub => {
            if let Some(ref fourk) = state.service.fourk_client {
                fourk.episode_streams(&id_param, season, episode).await
            } else {
                Err(ProviderError::Unavailable("4KHDHub not configured".into()))
            }
        }
        ProviderKind::Dramachi => {
            state
                .service
                .dramachi_client
                .episode_streams(&id_param, season, episode)
                .await
                .map_err(|e| ProviderError::Unavailable(e.to_string()))
        }
        _ => Err(ProviderError::Unavailable("Provider streams unsupported".into())),
    };

    let releases = releases_res.unwrap_or_default();

    let streams = releases
        .iter()
        .filter_map(|rel| {
            let direct = rel.direct_url()?;
            let quality = rel.quality.clone().unwrap_or_else(|| "1080p".into());
            let res_label = if quality.to_lowercase().contains("4k") {
                "2160p".into()
            } else {
                quality.clone()
            };
            let proxy_url = format!(
                "/api/engine/proxy/stream?url={}",
                urlencoding::encode(direct)
            );

            Some(StreamOptionOutput {
                quality,
                resolution: res_label,
                codec: rel.codec.clone().unwrap_or_else(|| "mp4".into()),
                size_bytes: rel.size_bytes,
                language: rel.language.clone(),
                url: proxy_url,
                direct_url: direct.to_string(),
                source_label: rel.source_label().to_string(),
            })
        })
        .collect::<Vec<_>>();

    // Fetch subtitles
    let sibling_ids = vec![id_param.clone()];
    let captions = state
        .service
        .get_ext_captions(&id_param, "", &sibling_ids, season, episode)
        .await
        .unwrap_or_default();

    let subtitles = captions
        .into_iter()
        .map(|cap| {
            let proxy_sub_url = format!(
                "/api/engine/proxy/subtitle?url={}",
                urlencoding::encode(&cap.url)
            );
            SubtitleOptionOutput {
                language: cap.name.clone(),
                label: cap.name,
                url: proxy_sub_url,
                format: "vtt",
            }
        })
        .collect();

    let total_streams = streams.len();

    Ok(Json(StreamsResponse {
        id: id_param,
        provider: provider_param,
        season,
        episode,
        total_streams,
        streams,
        subtitles,
    }))
}

async fn proxy_stream_handler(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(query): Query<ProxyStreamQuery>,
) -> Response {
    let target_url = query.url.trim();
    if target_url.is_empty() {
        return (StatusCode::BAD_REQUEST, "Missing target URL").into_response();
    }

    let mut req = state.http_client.get(target_url);

    // Forward User-Agent
    req = req.header("User-Agent", "MovieBox-TUI");

    // Forward Referer if required (except for DASH .mpd)
    if !target_url.contains(".mpd") {
        if target_url.contains("sportslive") || target_url.contains("aoneroom") {
            req = req.header("Referer", "https://sportslive.wine");
        }
    }

    // Forward Range header if present
    if let Some(range_val) = headers.get(header::RANGE) {
        req = req.header(header::RANGE, range_val);
    }

    match req.send().await {
        Ok(upstream_resp) => {
            let status = upstream_resp.status();
            let mut res_builder = Response::builder().status(status);

            // Forward content headers
            let upstream_headers = upstream_resp.headers();
            for (key, val) in upstream_headers {
                if key == header::CONTENT_TYPE
                    || key == header::CONTENT_LENGTH
                    || key == header::CONTENT_RANGE
                    || key == header::ACCEPT_RANGES
                {
                    res_builder = res_builder.header(key, val);
                }
            }

            // Ensure Accept-Ranges is set
            res_builder = res_builder.header(header::ACCEPT_RANGES, "bytes");

            let stream = upstream_resp.bytes_stream();
            let body = axum::body::Body::from_stream(stream);

            res_builder
                .body(body)
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(err) => {
            tracing::warn!("Stream proxy upstream error: {err}");
            (StatusCode::BAD_GATEWAY, format!("Upstream stream error: {err}")).into_response()
        }
    }
}

async fn proxy_subtitle_handler(
    State(state): State<Arc<AppState>>,
    Query(query): Query<ProxySubtitleQuery>,
) -> Response {
    let target_url = query.url.trim();
    if target_url.is_empty() {
        return (StatusCode::BAD_REQUEST, "Missing subtitle URL").into_response();
    }

    match state.http_client.get(target_url).send().await {
        Ok(resp) => {
            let raw_text = resp.text().await.unwrap_or_default();
            let clean = raw_text
                .trim_start_matches('\u{FEFF}')
                .replace("\r\n", "\n")
                .replace('\r', "\n");

            let vtt_text = if !clean.trim_start().starts_with("WEBVTT") {
                let mut vtt = String::from("WEBVTT\n\n");
                for line in clean.lines() {
                    if line.contains("-->") {
                        vtt.push_str(&line.replace(',', "."));
                    } else {
                        vtt.push_str(line);
                    }
                    vtt.push('\n');
                }
                vtt
            } else {
                clean
            };

            Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, "text/vtt; charset=utf-8")
                .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                .body(axum::body::Body::from(vtt_text))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(err) => (
            StatusCode::BAD_GATEWAY,
            format!("Subtitle fetch error: {err}"),
        )
            .into_response(),
    }
}

fn serialize_catalog_items(items: Vec<CatalogItem>) -> Vec<serde_json::Value> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::with_capacity(items.len());
    for item in items {
        let key = format!(
            "{}::{}",
            item.id.provider.cache_key(),
            item.id.value
        );
        if !seen.insert(key) {
            continue;
        }
        out.push(serde_json::json!({
            "id": item.id.value,
            "provider": item.id.provider.cache_key(),
            "title": item.title,
            "media_type": match item.media_type {
                moviebox_tui::providers::models::MediaType::Series => "series",
                moviebox_tui::providers::models::MediaType::Movie => "movie",
            },
            "year": item.year,
            "poster_url": item.poster_url,
            "season_count": item.season_count,
            "provider_label": item.id.provider.label(),
            "has_direct_stream": true
        }));
    }
    out
}

async fn gather_multi_provider_feed(state: &AppState, page: usize, popular_mode: bool) -> Vec<CatalogItem> {
    let mut collected = Vec::new();
    let p = page.max(1);

    // 1. MovieBox TUI homepage tabs ("2" = Trending/Browse, "0" = All)
    let tab = if popular_mode { "0" } else { "2" };
    if let Ok((items, _)) = state.service.homepage(tab, p).await {
        collected.extend(items);
    }

    // 2. Concurrent latest/popular harvest across MovieBox, 4KHDHub & Dramachi
    let query = if popular_mode {
        match p {
            1 => "the",
            2 => "action",
            3 => "dark",
            4 => "love",
            _ => "star",
        }
    } else {
        match p {
            1 => "2026",
            2 => "2025",
            3 => "2024",
            4 => "hindi",
            _ => "thriller",
        }
    };

    let mb_fut = state.service.search_typed(ProviderKind::MovieBox, query, p);
    let fk_fut = state.service.search_typed(ProviderKind::FourKHdHub, query, p);
    let dm_fut = state.service.search_typed(ProviderKind::Dramachi, query, p);
    let (mb_res, fk_res, dm_res) = tokio::join!(mb_fut, fk_fut, dm_fut);

    if let Ok(items) = mb_res {
        collected.extend(items);
    }
    if let Ok(items) = fk_res {
        collected.extend(items);
    }
    if let Ok(items) = dm_res {
        collected.extend(items);
    }

    collected
}

async fn catalog_latest_handler(
    State(state): State<Arc<AppState>>,
    Query(query): Query<CatalogFeedQuery>,
) -> Json<serde_json::Value> {
    let page = query.page.unwrap_or(1).clamp(1, 5);
    let items = gather_multi_provider_feed(&state, page, false).await;
    let list = serialize_catalog_items(items);
    Json(serde_json::json!({
        "feed": "latest",
        "page": page,
        "total": list.len(),
        "items": list
    }))
}

async fn catalog_popular_handler(
    State(state): State<Arc<AppState>>,
    Query(query): Query<CatalogFeedQuery>,
) -> Json<serde_json::Value> {
    let page = query.page.unwrap_or(1).clamp(1, 5);
    let items = gather_multi_provider_feed(&state, page, true).await;
    let list = serialize_catalog_items(items);
    Json(serde_json::json!({
        "feed": "popular",
        "page": page,
        "total": list.len(),
        "items": list
    }))
}

async fn home_handler(State(state): State<Arc<AppState>>) -> Json<serde_json::Value> {
    let items = gather_multi_provider_feed(&state, 1, false).await;
    let list = serialize_catalog_items(items);
    Json(serde_json::json!({ "items": list }))
}
