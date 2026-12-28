//! El lanzador de MANGALOS (docs/DISTRIBUCION.md).
//!
//! La app que se instala pesa unos megas: trae la pantalla del lanzador y nada del juego. Al abrirla, el lanzador
//! (`ui/launcher.js`) lee el manifiesto publicado, decide que paquetes faltan y se los pide a este modulo, que hace lo
//! pesado:
//!
//! - **descargar** cada paquete probando las direcciones en orden (CDN y espejos), con reintentos y esperas crecientes,
//!   **reanudando** lo ya bajado (`Range`) y **comprobando su huella** sha256 antes de aceptarlo;
//! - **descomprimir** sus objetos (cada fichero del juego, nombrado por su huella) en `content/objects`;
//! - **servir el juego** con el protocolo `game://` desde el disco: cada ruta (`/index.html`, `/pokemon/x/front`...) se
//!   busca en el indice instalado y se sirve su objeto, descomprimido si va en gzip y por rangos si se pide asi. El
//!   juego corre en ese origen, asi que sus rutas absolutas funcionan igual que en la web.
//!
//! Ademas guarda lo que el juego le cuenta al lanzador (27-dic): **tu personaje y tu equipo** (`save_card`, para pintarlos en
//! su portada) y los **ajustes** comunes (`set_settings`: el idioma, sea cual sea el sitio donde se eligio, y la pantalla
//! completa). Van en `profile/`, aparte de `content/`, para que Reparar no los borre. El juego puede llamar a estas ordenes
//! porque Tauri da por local toda pagina de un protocolo registrado aqui (`is_local_url`); un juego anterior no las llama y
//! un lanzador anterior no las tiene, y en los dos casos no pasa nada.
//!
//! Y se pone al dia a si mismo (`update_launcher`, 27-dic): baja su version nueva, comprueba la firma y se vuelve a abrir.
//!
//! Lo que el juego pide a `/api` no llega aqui: lo contesta el propio juego desde el contenido
//! (`packages/game/src/content/router.ts`).

use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::http::{header, Response, StatusCode};
use tauri::{AppHandle, Emitter, Manager};

/// Una entrada del indice instalado: huella, tipo y si va en gzip.
struct Entry {
    hash: String,
    kind: String,
    gzip: bool,
}

#[derive(Default)]
struct Content {
    index: RwLock<Option<Arc<HashMap<String, Entry>>>>,
}

const MAX_ATTEMPTS: u32 = 14;

fn content_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("content");
    std::fs::create_dir_all(dir.join("objects")).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn valid_hash(text: &str) -> bool {
    !text.is_empty() && text.len() <= 64 && text.bytes().all(|b| b.is_ascii_hexdigit())
}

fn valid_name(text: &str) -> bool {
    !text.is_empty() && text.len() < 120 && text.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.') && !text.contains("..")
}

/// Lee `installed.json` y monta el indice que usa el protocolo.
fn load_index(dir: &Path) -> Option<HashMap<String, Entry>> {
    let text = std::fs::read_to_string(dir.join("installed.json")).ok()?;
    let value: serde_json::Value = serde_json::from_str(&text).ok()?;
    let mut out = HashMap::new();
    for (path, entry) in value.get("index")?.as_object()? {
        let list = entry.as_array()?;
        let hash = list.first()?.as_str()?.to_string();
        let kind = list.get(1).and_then(|v| v.as_str()).unwrap_or("application/octet-stream").to_string();
        let gzip = list.get(3).and_then(|v| v.as_u64()).unwrap_or(0) == 1;
        out.insert(path.clone(), Entry { hash, kind, gzip });
    }
    Some(out)
}

fn index_of(app: &AppHandle) -> Option<Arc<HashMap<String, Entry>>> {
    let state = app.state::<Content>();
    if let Some(found) = state.index.read().ok()?.as_ref() {
        return Some(found.clone());
    }
    let dir = content_dir(app).ok()?;
    let loaded = Arc::new(load_index(&dir)?);
    *state.index.write().ok()? = Some(loaded.clone());
    Some(loaded)
}

fn reload_index(app: &AppHandle) {
    if let Ok(mut slot) = app.state::<Content>().index.write() {
        *slot = None;
    }
}

fn respond(status: StatusCode, kind: &str, body: Vec<u8>, extra: &[(&str, String)]) -> Response<Vec<u8>> {
    let mut builder = Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, kind)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::CACHE_CONTROL, "no-cache");
    for (name, value) in extra {
        builder = builder.header(*name, value.as_str());
    }
    builder.body(body).unwrap_or_else(|_| Response::new(Vec::new()))
}

/// Lo que sirve `game://`: el fichero del juego que corresponde a la ruta.
fn serve(app: &AppHandle, path: &str, range: Option<String>) -> Response<Vec<u8>> {
    let decoded = percent_encoding::percent_decode_str(path).decode_utf8_lossy().to_string();
    let path = if decoded == "/" || decoded.is_empty() { "/index.html".to_string() } else { decoded };
    let Some(index) = index_of(app) else {
        return respond(StatusCode::SERVICE_UNAVAILABLE, "text/plain", b"El juego no esta instalado.".to_vec(), &[]);
    };
    let Some(entry) = index.get(&path) else {
        return respond(StatusCode::NOT_FOUND, "text/plain", format!("No esta en el contenido: {path}").into_bytes(), &[]);
    };
    let Ok(dir) = content_dir(app) else {
        return respond(StatusCode::INTERNAL_SERVER_ERROR, "text/plain", Vec::new(), &[]);
    };
    let Ok(raw) = std::fs::read(dir.join("objects").join(&entry.hash)) else {
        // Un objeto que no esta: una voz de un idioma que no se instalo, por ejemplo. El juego sigue sin el.
        return respond(StatusCode::NOT_FOUND, "text/plain", Vec::new(), &[]);
    };
    let body = if entry.gzip {
        let mut out = Vec::with_capacity(raw.len() * 4);
        if flate2::read::GzDecoder::new(&raw[..]).read_to_end(&mut out).is_err() {
            return respond(StatusCode::INTERNAL_SERVER_ERROR, "text/plain", Vec::new(), &[]);
        }
        out
    } else {
        raw
    };
    // Por rangos, para un <audio> que salta al medio (WebKit lo pide asi).
    if let Some(range) = range.and_then(|value| value.strip_prefix("bytes=").map(str::to_string)) {
        let total = body.len();
        let mut parts = range.splitn(2, '-');
        let start = parts.next().and_then(|v| v.trim().parse::<usize>().ok()).unwrap_or(0);
        let end = parts.next().and_then(|v| v.trim().parse::<usize>().ok()).unwrap_or(total.saturating_sub(1)).min(total.saturating_sub(1));
        if start <= end && start < total {
            let slice = body[start..=end].to_vec();
            return respond(
                StatusCode::PARTIAL_CONTENT,
                &entry.kind,
                slice,
                &[("Content-Range", format!("bytes {start}-{end}/{total}")), ("Accept-Ranges", "bytes".to_string())],
            );
        }
        return respond(StatusCode::RANGE_NOT_SATISFIABLE, &entry.kind, Vec::new(), &[("Content-Range", format!("bytes */{total}"))]);
    }
    respond(StatusCode::OK, &entry.kind, body, &[("Accept-Ranges", "bytes".to_string())])
}

#[derive(Clone, Serialize)]
struct Progress {
    name: String,
    received: u64,
    total: u64,
    attempt: u32,
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1 << 20];
    loop {
        let read = file.read(&mut buffer).map_err(|e| e.to_string())?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hex::encode(hasher.finalize()))
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .user_agent("MANGALOS-Launcher/1.0")
        .build()
        .map_err(|e| e.to_string())
}

/// Un intento de bajar (o seguir bajando) un paquete en `part`. Devuelve los bytes que hay al acabar.
async fn try_download(app: &AppHandle, client: &reqwest::Client, url: &str, part: &Path, name: &str, size: u64, attempt: u32) -> Result<u64, String> {
    let mut have = tokio::fs::metadata(part).await.map(|m| m.len()).unwrap_or(0);
    if have > size {
        let _ = tokio::fs::remove_file(part).await;
        have = 0;
    }
    if have == size {
        return Ok(have);
    }
    let mut request = client.get(url);
    if have > 0 {
        request = request.header(header::RANGE, format!("bytes={have}-"));
    }
    let response = request.send().await.map_err(|e| e.to_string())?;
    let status = response.status();
    if status == StatusCode::RANGE_NOT_SATISFIABLE {
        let _ = tokio::fs::remove_file(part).await;
        return Err("rango no valido, se empieza de nuevo".into());
    }
    if !(status == StatusCode::OK || status == StatusCode::PARTIAL_CONTENT) {
        return Err(format!("HTTP {status}"));
    }
    // Un 200 a una peticion con rango: el servidor no reanuda, se empieza de cero.
    let append = status == StatusCode::PARTIAL_CONTENT && have > 0;
    if !append {
        have = 0;
    }
    let mut file = tokio::fs::OpenOptions::new()
        .create(true)
        .write(true)
        .append(append)
        .truncate(!append)
        .open(part)
        .await
        .map_err(|e| e.to_string())?;
    let mut stream = response.bytes_stream();
    let mut last = Instant::now();
    loop {
        // Si en 30 s no llega nada, la conexion se da por muerta (y se reanuda en el siguiente intento).
        let next = tokio::time::timeout(Duration::from_secs(30), stream.next()).await.map_err(|_| "sin datos en 30 s".to_string())?;
        let Some(chunk) = next else { break };
        let chunk = chunk.map_err(|e| e.to_string())?;
        tokio::io::AsyncWriteExt::write_all(&mut file, &chunk).await.map_err(|e| e.to_string())?;
        have += chunk.len() as u64;
        if last.elapsed() > Duration::from_millis(200) {
            last = Instant::now();
            let _ = app.emit("pack-progress", Progress { name: name.to_string(), received: have, total: size, attempt });
        }
    }
    tokio::io::AsyncWriteExt::flush(&mut file).await.map_err(|e| e.to_string())?;
    let _ = app.emit("pack-progress", Progress { name: name.to_string(), received: have, total: size, attempt });
    Ok(have)
}

/// Baja un paquete con reintentos, reanudando y probando las direcciones en orden, y comprueba su huella.
#[tauri::command]
async fn download_pack(app: AppHandle, urls: Vec<String>, name: String, sha256: String, size: u64) -> Result<(), String> {
    if !valid_name(&name) || urls.is_empty() {
        return Err("paquete no valido".into());
    }
    let dir = content_dir(&app)?.join("downloads");
    tokio::fs::create_dir_all(&dir).await.map_err(|e| e.to_string())?;
    let part = dir.join(format!("{name}.part"));
    let done = dir.join(&name);
    if done.exists() {
        return Ok(());
    }
    let client = client()?;
    let mut last_error = String::new();
    for attempt in 0..MAX_ATTEMPTS {
        let url = &urls[attempt as usize % urls.len()];
        match try_download(&app, &client, url, &part, &name, size, attempt).await {
            Ok(have) if have == size => {
                let check_part = part.clone();
                let digest = tauri::async_runtime::spawn_blocking(move || sha256_file(&check_part)).await.map_err(|e| e.to_string())??;
                if digest.eq_ignore_ascii_case(&sha256) {
                    tokio::fs::rename(&part, &done).await.map_err(|e| e.to_string())?;
                    return Ok(());
                }
                // Llego entero pero no es el que tiene que ser (un espejo viejo, un proxy): se borra y se vuelve a bajar.
                let _ = tokio::fs::remove_file(&part).await;
                last_error = format!("{name}: la huella no coincide");
            }
            Ok(have) => last_error = format!("{name}: se corto en {have} de {size} bytes"),
            Err(error) => last_error = format!("{name}: {error}"),
        }
        let wait = Duration::from_millis((1000u64 << attempt.min(5)).min(30_000));
        tokio::time::sleep(wait).await;
    }
    Err(last_error)
}

/// Saca de un paquete bajado los objetos que faltan y borra el zip.
#[tauri::command]
async fn extract_pack(app: AppHandle, name: String) -> Result<u32, String> {
    if !valid_name(&name) {
        return Err("paquete no valido".into());
    }
    let dir = content_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<u32, String> {
        let zip_path = dir.join("downloads").join(&name);
        let file = std::fs::File::open(&zip_path).map_err(|e| e.to_string())?;
        let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
        let objects = dir.join("objects");
        let mut written = 0u32;
        for i in 0..archive.len() {
            let mut item = archive.by_index(i).map_err(|e| e.to_string())?;
            let hash = item.name().to_string();
            if !valid_hash(&hash) {
                continue;
            }
            let target = objects.join(&hash);
            if target.exists() {
                continue;
            }
            let tmp = objects.join(format!("{hash}.tmp"));
            let mut out = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
            std::io::copy(&mut item, &mut out).map_err(|e| e.to_string())?;
            out.flush().map_err(|e| e.to_string())?;
            drop(out);
            std::fs::rename(&tmp, &target).map_err(|e| e.to_string())?;
            written += 1;
        }
        drop(archive);
        let _ = std::fs::remove_file(&zip_path);
        Ok(written)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// De estas huellas, las que no estan en el disco (para saber que paquetes hay que bajar).
#[tauri::command]
async fn missing_objects(app: AppHandle, hashes: Vec<String>) -> Result<Vec<String>, String> {
    let objects = content_dir(&app)?.join("objects");
    Ok(hashes.into_iter().filter(|hash| valid_hash(hash) && !objects.join(hash).exists()).collect())
}

/// Deja instalado un manifiesto: guarda su indice y borra los objetos que ya no usa nadie.
#[tauri::command]
async fn commit_install(app: AppHandle, manifest: String, groups: Vec<String>) -> Result<(), String> {
    let dir = content_dir(&app)?;
    let value: serde_json::Value = serde_json::from_str(&manifest).map_err(|e| e.to_string())?;
    let packs = value.get("packs").and_then(|v| v.as_array()).ok_or("manifiesto sin paquetes")?;
    let wanted: HashSet<usize> = packs
        .iter()
        .enumerate()
        .filter(|(_, pack)| pack.get("group").and_then(|g| g.as_str()).map(|g| groups.iter().any(|x| x == g)).unwrap_or(false))
        .map(|(i, _)| i)
        .collect();
    let index = value.get("index").and_then(|v| v.as_object()).ok_or("manifiesto sin indice")?;
    let mut keep: HashSet<String> = HashSet::new();
    for entry in index.values() {
        if let Some(list) = entry.as_array() {
            let pack = list.get(2).and_then(|v| v.as_u64()).unwrap_or(u64::MAX) as usize;
            if wanted.contains(&pack) {
                if let Some(hash) = list.first().and_then(|v| v.as_str()) {
                    keep.insert(hash.to_string());
                }
            }
        }
    }
    let installed = serde_json::json!({
        "version": value.get("version").cloned().unwrap_or(serde_json::Value::Null),
        "entry": value.get("entry").cloned().unwrap_or(serde_json::json!("/index.html")),
        "groups": groups,
        "index": value.get("index").cloned().unwrap_or(serde_json::json!({})),
    });
    let tmp = dir.join("installed.json.tmp");
    std::fs::write(&tmp, serde_json::to_vec(&installed).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, dir.join("installed.json")).map_err(|e| e.to_string())?;
    // Lo que sobra (versiones viejas, un idioma de voces que se quito) se borra.
    if let Ok(entries) = std::fs::read_dir(dir.join("objects")) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !keep.contains(&name) {
                let _ = std::fs::remove_file(entry.path());
            }
        }
    }
    reload_index(&app);
    Ok(())
}

#[derive(Serialize)]
struct Installed {
    version: Option<String>,
    groups: Vec<String>,
    dir: String,
}

/// Que hay instalado (version y paquetes), o nada.
#[tauri::command]
async fn installed_info(app: AppHandle) -> Result<Option<Installed>, String> {
    let dir = content_dir(&app)?;
    let Ok(text) = std::fs::read_to_string(dir.join("installed.json")) else { return Ok(None) };
    let value: serde_json::Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let groups = value
        .get("groups")
        .and_then(|v| v.as_array())
        .map(|list| list.iter().filter_map(|g| g.as_str().map(str::to_string)).collect())
        .unwrap_or_default();
    Ok(Some(Installed { version: value.get("version").and_then(|v| v.as_str()).map(str::to_string), groups, dir: dir.to_string_lossy().to_string() }))
}

/// El manifiesto publicado, probando las direcciones en orden y con reintentos.
#[tauri::command]
async fn fetch_manifest(urls: Vec<String>) -> Result<String, String> {
    let client = client()?;
    let mut last_error = String::from("sin direcciones");
    for attempt in 0..(urls.len() as u32 * 3).max(1) {
        let Some(url) = urls.get(attempt as usize % urls.len().max(1)) else { break };
        let separator = if url.contains('?') { '&' } else { '?' };
        let fresh = format!("{url}{separator}t={}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0));
        match tokio::time::timeout(Duration::from_secs(25), client.get(&fresh).send()).await {
            Ok(Ok(response)) if response.status().is_success() => match response.text().await {
                Ok(text) => return Ok(text),
                Err(error) => last_error = error.to_string(),
            },
            Ok(Ok(response)) => last_error = format!("HTTP {}", response.status()),
            Ok(Err(error)) => last_error = error.to_string(),
            Err(_) => last_error = "tiempo agotado".into(),
        }
        tokio::time::sleep(Duration::from_millis(800 * (attempt as u64 + 1))).await;
    }
    Err(last_error)
}

/// Borra todo lo instalado (el boton "Reparar").
#[tauri::command]
async fn clear_content(app: AppHandle) -> Result<(), String> {
    let dir = content_dir(&app)?;
    let _ = std::fs::remove_dir_all(&dir);
    reload_index(&app);
    content_dir(&app)?;
    Ok(())
}

/// Tope de la ficha del jugador: su dibujo y las hojas de reposo de seis Pokemon caben de sobra.
const MAX_CARD: usize = 12 * 1024 * 1024;

fn profile_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("profile");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Escribe entero o nada: si se corta a medias queda lo de antes.
fn write_whole(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

fn read_settings(app: &AppHandle) -> serde_json::Map<String, serde_json::Value> {
    profile_dir(app)
        .ok()
        .and_then(|dir| std::fs::read(dir.join("settings.json")).ok())
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn merge_settings(app: &AppHandle, change: serde_json::Map<String, serde_json::Value>) -> Result<(), String> {
    let mut all = read_settings(app);
    all.extend(change);
    write_whole(&profile_dir(app)?.join("settings.json"), &serde_json::to_vec(&all).map_err(|e| e.to_string())?)
}

/// El juego deja aqui la ficha de quien juega (nombre, nivel, su dibujo y su equipo) para la portada del lanzador.
#[tauri::command]
async fn save_card(app: AppHandle, card: String) -> Result<(), String> {
    if card.len() > MAX_CARD {
        return Err("ficha demasiado grande".into());
    }
    serde_json::from_str::<serde::de::IgnoredAny>(&card).map_err(|e| e.to_string())?;
    write_whole(&profile_dir(&app)?.join("card.json"), card.as_bytes())
}

/// La ficha guardada, o nada si aun no se ha jugado.
#[tauri::command]
async fn read_card(app: AppHandle) -> Result<Option<String>, String> {
    Ok(std::fs::read_to_string(profile_dir(&app)?.join("card.json")).ok())
}

/// Lo que comparten el lanzador y el juego (`lang`, `fullscreen`).
#[tauri::command]
async fn get_settings(app: AppHandle) -> serde_json::Map<String, serde_json::Value> {
    read_settings(&app)
}

/// El idioma elegido, en el lanzador o dentro del juego: manda el ultimo.
#[tauri::command]
async fn set_language(app: AppHandle, lang: String) -> Result<(), String> {
    if !valid_name(&lang) || lang.len() > 8 {
        return Err("idioma no valido".into());
    }
    merge_settings(&app, serde_json::Map::from_iter([("lang".to_string(), lang.into())]))
}

/// Pasa a pantalla completa o vuelve a la ventana (y lo recuerda). En el movil no hay ventana: siempre `false`.
#[tauri::command]
async fn toggle_fullscreen(app: AppHandle, window: tauri::WebviewWindow) -> Result<bool, String> {
    #[cfg(desktop)]
    {
        let on = !window.is_fullscreen().map_err(|e| e.to_string())?;
        window.set_fullscreen(on).map_err(|e| e.to_string())?;
        merge_settings(&app, serde_json::Map::from_iter([("fullscreen".to_string(), on.into())]))?;
        Ok(on)
    }
    #[cfg(not(desktop))]
    {
        let _ = (app, window);
        Ok(false)
    }
}

/// Pone la version nueva del lanzador sin salir de el, y cuenta lo bajado con `launcher-progress`.
///
/// - En el ordenador lo hace el plugin de Tauri: lee `assets/launcher-update.json` de la web, baja el instalador, comprueba
///   su firma con la clave publica de `tauri.conf.json` (la privada esta solo en el llavero de quien publica), lo pone en
///   el sitio de este y vuelve a abrir. En Windows el instalador sale en modo pasivo y lo abre el.
/// - En Android baja el apk y abre el instalador del sistema, que es quien puede instalar: comprueba que la firma es la
///   misma y pregunta.
///
/// Si algo falla devuelve el error y la pantalla ofrece bajarlo a mano, como antes.
#[tauri::command]
async fn update_launcher(app: AppHandle, window: tauri::WebviewWindow, url: String) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_updater::UpdaterExt;
        let _ = (window, url);
        let updater = app.updater().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?.ok_or("la web no tiene un lanzador mas nuevo")?;
        let progress = app.clone();
        let mut received = 0u64;
        let mut last = Instant::now();
        let install = update.download_and_install(
            move |chunk, total| {
                received += chunk as u64;
                if last.elapsed() > Duration::from_millis(120) {
                    last = Instant::now();
                    let _ = progress.emit("launcher-progress", Progress { name: "launcher".into(), received, total: total.unwrap_or(0), attempt: 0 });
                }
            },
            || {},
        );
        tokio::time::timeout(Duration::from_secs(900), install).await.map_err(|_| "tiempo agotado".to_string())?.map_err(|e| e.to_string())?;
        app.restart()
    }
    #[cfg(target_os = "android")]
    {
        let file = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("mangalos-lanzador.apk");
        fetch_file(&app, &url, &file).await?;
        android_install(&window, &file)
    }
    #[cfg(not(any(desktop, target_os = "android")))]
    {
        let _ = (app, window, url);
        Err("aqui se actualiza desde la tienda".into())
    }
}

/// Baja un fichero entero contando lo recibido.
#[cfg(target_os = "android")]
async fn fetch_file(app: &AppHandle, url: &str, file: &Path) -> Result<(), String> {
    if let Some(dir) = file.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let response = client()?.get(url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let total = response.content_length().unwrap_or(0);
    let mut out = std::fs::File::create(file).map_err(|e| e.to_string())?;
    let mut stream = response.bytes_stream();
    let mut received = 0u64;
    let mut last = Instant::now();
    while let Some(chunk) = tokio::time::timeout(Duration::from_secs(30), stream.next()).await.map_err(|_| "sin datos en 30 s".to_string())? {
        let chunk = chunk.map_err(|e| e.to_string())?;
        out.write_all(&chunk).map_err(|e| e.to_string())?;
        received += chunk.len() as u64;
        if last.elapsed() > Duration::from_millis(120) {
            last = Instant::now();
            let _ = app.emit("launcher-progress", Progress { name: "launcher".into(), received, total, attempt: 0 });
        }
    }
    out.flush().map_err(|e| e.to_string())?;
    if total > 0 && received != total {
        return Err(format!("se corto en {received} de {total} bytes"));
    }
    Ok(())
}

/// Abre el instalador de Android con el apk bajado.
#[cfg(target_os = "android")]
fn android_install(window: &tauri::WebviewWindow, file: &Path) -> Result<(), String> {
    let file = file.to_string_lossy().to_string();
    let (tx, rx) = std::sync::mpsc::channel();
    window
        .with_webview(move |webview| {
            webview.jni_handle().exec(move |env, activity, _webview| {
                let result = open_installer(env, activity, &file).map_err(|error| {
                    // Una excepcion de Java sin limpiar cerraria la app al volver.
                    let _ = env.exception_clear();
                    error.to_string()
                });
                let _ = tx.send(result);
            });
        })
        .map_err(|e| e.to_string())?;
    rx.recv_timeout(Duration::from_secs(10)).map_err(|e| e.to_string())?
}

/// `startActivity(Intent(ACTION_VIEW, FileProvider.getUriForFile(...)))`. El `FileProvider` es el del proyecto que genera Tauri
/// (`<paquete>.fileprovider`, que ya da la carpeta de cache).
#[cfg(target_os = "android")]
fn open_installer(env: &mut jni::JNIEnv, activity: &jni::objects::JObject, file: &str) -> jni::errors::Result<()> {
    use jni::objects::{JClass, JObject, JString, JValue};
    let path = env.new_string(file)?;
    let java_file = env.new_object("java/io/File", "(Ljava/lang/String;)V", &[JValue::Object(&path)])?;
    let package: JString = env.call_method(activity, "getPackageName", "()Ljava/lang/String;", &[])?.l()?.into();
    let package: String = env.get_string(&package)?.into();
    let authority = env.new_string(format!("{package}.fileprovider"))?;
    // Las clases de la app (FileProvider es de AndroidX) no las ve `find_class` desde aqui: se piden a su cargador.
    let loader = env.call_method(activity, "getClassLoader", "()Ljava/lang/ClassLoader;", &[])?.l()?;
    let name = env.new_string("androidx.core.content.FileProvider")?;
    let provider: JClass = env.call_method(&loader, "loadClass", "(Ljava/lang/String;)Ljava/lang/Class;", &[JValue::Object(&name)])?.l()?.into();
    let uri = env
        .call_static_method(
            &provider,
            "getUriForFile",
            "(Landroid/content/Context;Ljava/lang/String;Ljava/io/File;)Landroid/net/Uri;",
            &[JValue::Object(activity), JValue::Object(&authority), JValue::Object(&java_file)],
        )?
        .l()?;
    let action = env.new_string("android.intent.action.VIEW")?;
    let intent: JObject = env.new_object("android/content/Intent", "(Ljava/lang/String;)V", &[JValue::Object(&action)])?;
    let kind = env.new_string("application/vnd.android.package-archive")?;
    env.call_method(
        &intent,
        "setDataAndType",
        "(Landroid/net/Uri;Ljava/lang/String;)Landroid/content/Intent;",
        &[JValue::Object(&uri), JValue::Object(&kind)],
    )?;
    // FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK
    env.call_method(&intent, "addFlags", "(I)Landroid/content/Intent;", &[JValue::Int(0x0000_0001 | 0x1000_0000)])?;
    env.call_method(activity, "startActivity", "(Landroid/content/Intent;)V", &[JValue::Object(&intent)])?;
    Ok(())
}

/// Cierra la aplicacion (a pantalla completa no hay boton de cerrar).
#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

/// La direccion del juego en el protocolo `game://` (en Windows y Android las webviews lo llaman `http://game.localhost`).
#[tauri::command]
fn game_url() -> String {
    if cfg!(any(target_os = "windows", target_os = "android")) {
        "http://game.localhost/index.html".to_string()
    } else {
        "game://localhost/index.html".to_string()
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .manage(Content::default())
        .register_asynchronous_uri_scheme_protocol("game", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            let path = request.uri().path().to_string();
            let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok()).map(str::to_string);
            tauri::async_runtime::spawn_blocking(move || {
                let response = serve(&app, &path, range);
                // En Apple se contesta desde el hilo principal, que es donde WebKit avisa de que una peticion se cancelo: asi
                // no puede cancelarse entre que se comprueba y se contesta (26-dic, el cierre en el Mac). Leer y
                // descomprimir, que es lo que tarda, ya se hizo aqui.
                #[cfg(any(target_os = "macos", target_os = "ios"))]
                {
                    let _ = app.run_on_main_thread(move || responder.respond(response));
                }
                #[cfg(not(any(target_os = "macos", target_os = "ios")))]
                responder.respond(response);
            });
        })
        .invoke_handler(tauri::generate_handler![
            download_pack,
            extract_pack,
            missing_objects,
            commit_install,
            installed_info,
            fetch_manifest,
            clear_content,
            game_url,
            save_card,
            read_card,
            get_settings,
            set_language,
            toggle_fullscreen,
            update_launcher,
            quit
        ])
        .setup(|app| {
            // Quien lo dejo a pantalla completa lo vuelve a abrir asi (si no, maximizado: `tauri.conf.json`).
            #[cfg(desktop)]
            if read_settings(app.handle()).get("fullscreen").and_then(|v| v.as_bool()).unwrap_or(false) {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_fullscreen(true);
                }
            }
            let _ = app;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo arrancar el lanzador");
}
