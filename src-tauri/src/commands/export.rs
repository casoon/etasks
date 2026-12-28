use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::Manager;

use crate::commands::entities;
use crate::commands::fsutil::{free_path, plain_file_name};
use crate::state::DbState;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
/// Lists missing from the payload leave the matching tables untouched.
/// Profile and workspace meta are never part of an import.
pub struct SnapshotImportPayload {
    #[serde(default)]
    pub tasks: Option<Vec<Value>>,
    #[serde(default)]
    pub blocks: Option<Vec<Value>>,
    #[serde(default)]
    pub goals: Option<Vec<Value>>,
    #[serde(default)]
    pub notes: Option<Vec<Value>>,
    #[serde(default)]
    pub clients: Option<Vec<Value>>,
    #[serde(default)]
    pub projects: Option<Vec<Value>>,
    #[serde(default)]
    pub services: Option<Vec<Value>>,
    #[serde(default)]
    pub time_entries: Option<Vec<Value>>,
    #[serde(default)]
    pub templates: Option<Vec<Value>>,
    #[serde(default)]
    pub billing_items: Option<Vec<Value>>,
    #[serde(default)]
    pub billing_item_tasks: Option<Vec<Value>>,
    #[serde(default)]
    pub day_plans: Option<Vec<Value>>,
    #[serde(default)]
    pub invoices: Option<Vec<Value>>,
    // Absent in backups from older versions.
    #[serde(default)]
    pub termine: Option<Vec<Value>>,
    #[serde(default)]
    pub week_plans: Option<Vec<Value>>,
}

#[tauri::command]
pub async fn export_to_file(
    app: tauri::AppHandle,
    json: String,
    filename: String,
    directory: Option<String>,
) -> Result<String, String> {
    let base_dir = match directory {
        Some(dir) if !dir.trim().is_empty() => std::path::PathBuf::from(dir),
        _ => app.path().download_dir().map_err(|e| e.to_string())?,
    };
    std::fs::create_dir_all(&base_dir).map_err(|e| e.to_string())?;
    let path = free_path(&base_dir, &plain_file_name(&filename)?, None);
    std::fs::write(&path, &json).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

/// Wie viele Tages-Sicherungen pro Arbeitsbereich im Ordner bleiben.
const KEEP_DAILY_SNAPSHOTS: usize = 14;

/// Zerlegt `snapshot-<slug>-<YYYY-MM-DD>.json` in Slug und Datum; alles andere ist keine eigene Sicherung.
fn snapshot_parts(name: &str) -> Option<(&str, &str)> {
    let rest = name.strip_prefix("snapshot-")?.strip_suffix(".json")?;
    let (slug, date) = rest.split_at(rest.len().checked_sub(10)?);
    let slug = slug.strip_suffix('-')?;
    let b = date.as_bytes();
    let is_date = b.iter().enumerate().all(|(i, c)| match i {
        4 | 7 => *c == b'-',
        _ => c.is_ascii_digit(),
    });
    (is_date && !slug.is_empty()).then_some((slug, date))
}

/// Löscht die ältesten Tages-Sicherungen desselben Arbeitsbereichs über `keep` hinaus.
/// Angefasst werden nur Dateien, die exakt dem eigenen Namensmuster entsprechen.
fn prune_snapshots(dir: &std::path::Path, slug: &str, keep: usize) -> Result<(), String> {
    let mut own: Vec<(String, std::path::PathBuf)> = std::fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|entry| {
            let entry = entry.ok()?;
            let name = entry.file_name().to_string_lossy().to_string();
            let (file_slug, date) = snapshot_parts(&name)?;
            (file_slug == slug && entry.file_type().ok()?.is_file())
                .then(|| (date.to_string(), entry.path()))
        })
        .collect();
    own.sort();
    let excess = own.len().saturating_sub(keep);
    for (_, path) in own.into_iter().take(excess) {
        std::fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn snapshot_dir(app: &tauri::AppHandle, directory: Option<String>) -> Result<std::path::PathBuf, String> {
    let base_dir = match directory {
        Some(dir) if !dir.trim().is_empty() => std::path::PathBuf::from(dir),
        _ => app.path().download_dir().map_err(|e| e.to_string())?,
    };
    Ok(base_dir.join("Sicherungen"))
}

/// Schreibt die tägliche Sicherung in `<directory>/Sicherungen` (Standard: Downloads-Ordner)
/// und behält die letzten 14 pro Arbeitsbereich.
#[tauri::command]
pub async fn save_daily_snapshot(
    app: tauri::AppHandle,
    json: String,
    filename: String,
    directory: Option<String>,
) -> Result<String, String> {
    let dir = snapshot_dir(&app, directory)?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let filename = plain_file_name(&filename)?;
    let (slug, _) = snapshot_parts(&filename).ok_or("Ungültiger Sicherungsname")?;
    let slug = slug.to_string();
    // Die Sicherung desselben Tages darf ihre Datei überschreiben.
    let path = dir.join(&filename);
    std::fs::write(&path, &json).map_err(|e| e.to_string())?;
    prune_snapshots(&dir, &slug, KEEP_DAILY_SNAPSHOTS)?;
    Ok(path.to_string_lossy().to_string())
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotInfo {
    pub filename: String,
    /// `YYYY-MM-DD` aus dem Dateinamen.
    pub date: String,
    pub size_bytes: u64,
}

/// Eigene Sicherungen des Arbeitsbereichs `slug` im Ordner, neueste zuerst.
fn list_snapshot_files(dir: &std::path::Path, slug: &str) -> Result<Vec<SnapshotInfo>, String> {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e.to_string()),
    };
    let mut list: Vec<SnapshotInfo> = entries
        .filter_map(|entry| {
            let entry = entry.ok()?;
            let name = entry.file_name().to_string_lossy().to_string();
            let (file_slug, date) = snapshot_parts(&name)?;
            let meta = entry.metadata().ok()?;
            let date = date.to_string();
            (file_slug == slug && meta.is_file()).then(|| SnapshotInfo {
                date,
                size_bytes: meta.len(),
                filename: name,
            })
        })
        .collect();
    list.sort_by(|a, b| b.date.cmp(&a.date));
    Ok(list)
}

/// Listet die Sicherungen des Arbeitsbereichs im Ordner `Sicherungen`.
#[tauri::command]
pub async fn list_snapshots(
    app: tauri::AppHandle,
    slug: String,
    directory: Option<String>,
) -> Result<Vec<SnapshotInfo>, String> {
    list_snapshot_files(&snapshot_dir(&app, directory)?, &slug)
}

/// Liest den Text einer Sicherung; nur Dateien mit eigenem Namensmuster im Ordner `Sicherungen`.
#[tauri::command]
pub async fn read_snapshot(
    app: tauri::AppHandle,
    filename: String,
    directory: Option<String>,
) -> Result<String, String> {
    let filename = plain_file_name(&filename)?;
    snapshot_parts(&filename).ok_or("Ungültiger Sicherungsname")?;
    std::fs::read_to_string(snapshot_dir(&app, directory)?.join(&filename)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_snapshot(
    state: tauri::State<DbState>,
    payload: SnapshotImportPayload,
) -> Result<(), String> {
    let mut guard = state.lock();
    import_payload(guard.as_mut().ok_or("Keine Datenbank geöffnet")?, payload)
}

/// Replaces the lists contained in the payload, all in one transaction.
fn import_payload(conn: &mut rusqlite::Connection, payload: SnapshotImportPayload) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let clear = |table: &str| {
        tx.execute(&format!("DELETE FROM {table}"), []).map_err(|e| e.to_string())
    };

    for (table, list) in [
        (&entities::TASKS, payload.tasks),
        (&entities::CLIENTS, payload.clients),
        (&entities::PROJECTS, payload.projects),
        (&entities::SERVICES, payload.services),
        (&entities::BILLING_ITEMS, payload.billing_items),
        (&entities::TIME_ENTRIES, payload.time_entries),
        (&entities::CALENDAR_BLOCKS, payload.blocks),
        (&entities::WEEKLY_GOALS, payload.goals),
        (&entities::WEEK_PLANS, payload.week_plans),
        (&entities::DAILY_NOTES, payload.notes),
        (&entities::PROJECT_TEMPLATES, payload.templates),
        (&entities::INVOICES, payload.invoices),
        (&entities::TERMINE, payload.termine),
    ] {
        let Some(list) = list else { continue };
        clear(table.name)?;
        for item in &list {
            entities::upsert(&tx, table, item)?;
        }
    }

    if let Some(plans) = payload.day_plans {
        clear("day_plans")?;
        for plan in &plans {
            entities::upsert_day_plan_in(&tx, plan)?;
        }
    }

    if let Some(links) = payload.billing_item_tasks {
        clear("billing_item_tasks")?;
        for link in &links {
            let field = |name: &str| {
                link[name].as_str().ok_or_else(|| format!("billing_item_task: missing {name}"))
            };
            entities::link_task(&tx, field("billingItemId")?, field("taskId")?, field("createdAt")?)?;
        }
    }

    tx.commit().map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn touch(dir: &std::path::Path, name: &str) {
        std::fs::write(dir.join(name), "{}").unwrap();
    }

    fn names(dir: &std::path::Path) -> Vec<String> {
        let mut v: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        v.sort();
        v
    }

    #[test]
    fn only_own_pattern_is_recognised() {
        assert_eq!(
            snapshot_parts("snapshot-buero-a-2026-03-28.json"),
            Some(("buero-a", "2026-03-28"))
        );
        assert_eq!(snapshot_parts("snapshot-2026-03-28.json"), None);
        assert_eq!(snapshot_parts("snapshot-x-2026-3-28.json"), None);
        assert_eq!(snapshot_parts("etasks-export-x-2026-03-28.json"), None);
        assert_eq!(snapshot_parts("snapshot-x-2026-03-28.json.bak"), None);
    }

    #[test]
    fn lists_own_snapshots_newest_first() {
        let dir = std::env::temp_dir().join(format!("etasks-list-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        touch(&dir, "snapshot-a-2026-03-01.json");
        touch(&dir, "snapshot-a-2026-03-03.json");
        touch(&dir, "snapshot-b-2026-03-04.json");
        touch(&dir, "notes.json");

        let list = list_snapshot_files(&dir, "a").unwrap();
        assert_eq!(
            list.iter().map(|i| i.filename.as_str()).collect::<Vec<_>>(),
            vec!["snapshot-a-2026-03-03.json", "snapshot-a-2026-03-01.json"]
        );
        assert_eq!(list[0].date, "2026-03-03");
        assert!(list_snapshot_files(&dir.join("fehlt"), "a").unwrap().is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn prune_keeps_newest_of_same_workspace_and_ignores_the_rest() {
        let dir = std::env::temp_dir().join(format!("etasks-prune-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        for day in 1..=5 {
            touch(&dir, &format!("snapshot-a-2026-03-0{day}.json"));
        }
        touch(&dir, "snapshot-a-b-2026-03-01.json");
        touch(&dir, "snapshot-other-2026-01-01.json");
        touch(&dir, "notes.json");
        touch(&dir, "etasks-export-a-2026-01-01.json");

        prune_snapshots(&dir, "a", 3).unwrap();

        assert_eq!(
            names(&dir),
            vec![
                "etasks-export-a-2026-01-01.json",
                "notes.json",
                "snapshot-a-2026-03-03.json",
                "snapshot-a-2026-03-04.json",
                "snapshot-a-2026-03-05.json",
                "snapshot-a-b-2026-03-01.json",
                "snapshot-other-2026-01-01.json",
            ]
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn import_replaces_contained_lists_and_rolls_back_on_error() {
        let mut conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::commands::database::init_schema(&mut conn).unwrap();
        let import = |conn: &mut rusqlite::Connection, json: Value| {
            import_payload(conn, serde_json::from_value(json).unwrap())
        };
        let ids = |conn: &rusqlite::Connection, table: &str| -> Vec<String> {
            conn.prepare(&format!("SELECT id FROM {table} ORDER BY id"))
                .unwrap()
                .query_map([], |r| r.get(0))
                .unwrap()
                .map(Result::unwrap)
                .collect()
        };
        import(&mut conn, serde_json::json!({
            "tasks": [{"id": "t1"}],
            "termine": [{"id": "m1", "date": "2026-11-12"}],
            "dayPlans": [{"id": "d1", "date": "2026-11-12"}],
            "billingItemTasks": [{"billingItemId": "b", "taskId": "t1", "createdAt": "x"}],
        }))
        .unwrap();
        import(&mut conn, serde_json::json!({"tasks": [{"id": "t2"}]})).unwrap();
        assert_eq!(ids(&conn, "tasks"), vec!["t2"]);
        assert_eq!(ids(&conn, "termine"), vec!["m1"]);
        assert_eq!(ids(&conn, "day_plans"), vec!["d1"]);

        assert!(import(&mut conn, serde_json::json!({"tasks": [], "termine": [{"date": "x"}]})).is_err());
        assert_eq!(ids(&conn, "tasks"), vec!["t2"]);
    }
}
