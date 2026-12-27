/// CRUD commands for the relational tables.
///
/// The full JSON object is stored in the `data` column; a few fields are additionally kept in
/// columns of their own (see `Table`). The import in `export.rs` writes through the same functions.
use rusqlite::types::Value as SqlValue;
use rusqlite::{params, Connection};
use serde_json::Value;
use tauri::State;

use crate::state::DbState;

// ── Tables ─────────────────────────────────────────────────────────────────

pub(crate) struct Table {
    pub name: &'static str,
    /// Primary key: column and JSON field.
    key: (&'static str, &'static str),
    /// Further columns filled from a JSON field.
    columns: &'static [(&'static str, &'static str)],
}

const fn table(name: &'static str, columns: &'static [(&'static str, &'static str)]) -> Table {
    Table { name, key: ("id", "id"), columns }
}

pub(crate) const TASKS: Table = table(
    "tasks",
    &[("planned_date", "plannedDate"), ("status", "status"), ("project_id", "projectId")],
);
pub(crate) const PROJECTS: Table =
    table("projects", &[("client_id", "clientId"), ("status", "status")]);
pub(crate) const CLIENTS: Table = table("clients", &[]);
pub(crate) const SERVICES: Table = table("services", &[]);
pub(crate) const BILLING_ITEMS: Table = table("billing_items", &[("project_id", "projectId")]);
pub(crate) const TIME_ENTRIES: Table =
    table("time_entries", &[("task_id", "taskId"), ("is_running", "isRunning")]);
const DAY_PLANS: Table = table("day_plans", &[("date", "date")]);
pub(crate) const CALENDAR_BLOCKS: Table =
    table("calendar_blocks", &[("date", "date"), ("task_id", "taskId")]);
pub(crate) const TERMINE: Table = table("termine", &[("date", "date")]);
pub(crate) const WEEKLY_GOALS: Table = table("weekly_goals", &[("week_start", "weekStart")]);
pub(crate) const WEEK_PLANS: Table =
    Table { name: "week_plans", key: ("week_start", "weekStart"), columns: &[] };
pub(crate) const DAILY_NOTES: Table =
    Table { name: "daily_notes", key: ("date", "date"), columns: &[] };
pub(crate) const INVOICES: Table = table(
    "invoices",
    &[("client_id", "clientId"), ("status", "status"), ("invoice_number", "invoiceNumber")],
);
pub(crate) const PROJECT_TEMPLATES: Table = table("project_templates", &[]);

// ── Helpers ────────────────────────────────────────────────────────────────

fn with_db<T>(
    state: State<DbState>,
    run: impl FnOnce(&mut Connection) -> Result<T, String>,
) -> Result<T, String> {
    let mut guard = state.lock();
    run(guard.as_mut().ok_or("Keine Datenbank geöffnet")?)
}

fn list(conn: &Connection, table: &Table) -> Result<Vec<Value>, String> {
    let name = table.name;
    let mut stmt = conn.prepare(&format!("SELECT data FROM {name}")).map_err(|e| e.to_string())?;
    let rows: rusqlite::Result<Vec<Option<Value>>> = stmt
        .query_map([], |row| {
            let data: String = row.get(0)?;
            Ok(match serde_json::from_str(&data) {
                Ok(value) => Some(value),
                Err(e) => {
                    eprintln!("[etasks] {name}: Zeile mit ungültigem JSON übersprungen ({e})");
                    None
                }
            })
        })
        .map_err(|e| e.to_string())?
        .collect();
    Ok(rows.map_err(|e| e.to_string())?.into_iter().flatten().collect())
}

fn column_value(value: &Value) -> SqlValue {
    match value {
        Value::String(s) => SqlValue::Text(s.clone()),
        Value::Bool(b) => SqlValue::Integer(i64::from(*b)),
        _ => SqlValue::Null,
    }
}

pub(crate) fn upsert(conn: &Connection, table: &Table, item: &Value) -> Result<(), String> {
    let (key_column, key_field) = table.key;
    let key = item[key_field]
        .as_str()
        .ok_or_else(|| format!("{}: missing {key_field}", table.name))?;
    let data = serde_json::to_string(item).map_err(|e| e.to_string())?;

    let mut names = vec![key_column, "data"];
    let mut values = vec![SqlValue::Text(key.to_string()), SqlValue::Text(data)];
    for (column, field) in table.columns {
        names.push(column);
        values.push(column_value(&item[*field]));
    }
    let placeholders: Vec<String> = (1..=names.len()).map(|i| format!("?{i}")).collect();
    let updates: Vec<String> =
        names[1..].iter().map(|name| format!("{name} = excluded.{name}")).collect();
    conn.execute(
        &format!(
            "INSERT INTO {} ({}) VALUES ({}) ON CONFLICT({key_column}) DO UPDATE SET {}",
            table.name,
            names.join(", "),
            placeholders.join(", "),
            updates.join(", ")
        ),
        rusqlite::params_from_iter(values),
    )
    .map_err(|e| format!("{}: {e}", table.name))?;
    Ok(())
}

fn delete(conn: &Connection, table: &Table, key: &str) -> Result<(), String> {
    conn.execute(&format!("DELETE FROM {} WHERE {} = ?1", table.name, table.key.0), params![key])
        .map_err(|e| e.to_string())?;
    Ok(())
}

// ── Tasks ─────────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_tasks(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &TASKS))
}

#[tauri::command]
pub fn upsert_task(state: State<DbState>, task: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &TASKS, &task))
}

#[tauri::command]
pub fn delete_task(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &TASKS, &id))
}

// ── Projects ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_projects(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &PROJECTS))
}

#[tauri::command]
pub fn upsert_project(state: State<DbState>, project: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &PROJECTS, &project))
}

#[tauri::command]
pub fn delete_project(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &PROJECTS, &id))
}

// ── Clients ───────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_clients(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &CLIENTS))
}

#[tauri::command]
pub fn upsert_client(state: State<DbState>, client: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &CLIENTS, &client))
}

#[tauri::command]
pub fn delete_client(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &CLIENTS, &id))
}

// ── Services ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_services(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &SERVICES))
}

#[tauri::command]
pub fn upsert_service(state: State<DbState>, service: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &SERVICES, &service))
}

#[tauri::command]
pub fn delete_service(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &SERVICES, &id))
}

// ── Billing Items ─────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_billing_items(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &BILLING_ITEMS))
}

#[tauri::command]
pub fn upsert_billing_item(state: State<DbState>, item: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &BILLING_ITEMS, &item))
}

#[tauri::command]
pub fn delete_billing_item(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete_billing_item_in(conn, &id))
}

/// Löscht die Position und ihre Verknüpfungen in einer Transaktion.
fn delete_billing_item_in(conn: &mut Connection, id: &str) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM billing_item_tasks WHERE billing_item_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    delete(&tx, &BILLING_ITEMS, id)?;
    tx.commit().map_err(|e| e.to_string())
}

// ── Billing Item Tasks (join) ─────────────────────────────────────────────────

#[tauri::command]
pub fn list_billing_item_tasks(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| {
        let mut stmt = conn
            .prepare("SELECT billing_item_id, task_id, created_at FROM billing_item_tasks")
            .map_err(|e| e.to_string())?;
        let rows: rusqlite::Result<Vec<Value>> = stmt
            .query_map([], |row| {
                Ok(serde_json::json!({
                    "billingItemId": row.get::<_, String>(0)?,
                    "taskId": row.get::<_, String>(1)?,
                    "createdAt": row.get::<_, String>(2)?,
                }))
            })
            .map_err(|e| e.to_string())?
            .collect();
        rows.map_err(|e| e.to_string())
    })
}

pub(crate) fn link_task(
    conn: &Connection,
    billing_item_id: &str,
    task_id: &str,
    created_at: &str,
) -> Result<(), String> {
    conn.execute(
        "INSERT OR IGNORE INTO billing_item_tasks (billing_item_id, task_id, created_at)
         VALUES (?1, ?2, ?3)",
        params![billing_item_id, task_id, created_at],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn add_billing_item_task(
    state: State<DbState>,
    billing_item_id: String,
    task_id: String,
    created_at: String,
) -> Result<(), String> {
    with_db(state, |conn| link_task(conn, &billing_item_id, &task_id, &created_at))
}

#[tauri::command]
pub fn remove_billing_item_task(
    state: State<DbState>,
    billing_item_id: String,
    task_id: String,
) -> Result<(), String> {
    with_db(state, |conn| {
        conn.execute(
            "DELETE FROM billing_item_tasks WHERE billing_item_id = ?1 AND task_id = ?2",
            params![billing_item_id, task_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    })
}

// ── Time Entries ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_time_entries(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &TIME_ENTRIES))
}

#[tauri::command]
pub fn upsert_time_entry(state: State<DbState>, entry: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &TIME_ENTRIES, &entry))
}

#[tauri::command]
pub fn delete_time_entry(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &TIME_ENTRIES, &id))
}

// ── Day Plans ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_day_plans(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &DAY_PLANS))
}

#[tauri::command]
pub fn upsert_day_plan(state: State<DbState>, plan: Value) -> Result<(), String> {
    with_db(state, |conn| {
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        upsert_day_plan_in(&tx, &plan)?;
        tx.commit().map_err(|e| e.to_string())
    })
}

/// Ein Tagesplan ist über `id` und über `date` eindeutig: derselbe Tag ersetzt den bisherigen
/// Plan dieses Tages, dieselbe `id` mit neuem Datum verschiebt den Plan.
pub(crate) fn upsert_day_plan_in(conn: &Connection, plan: &Value) -> Result<(), String> {
    conn.execute(
        "DELETE FROM day_plans WHERE date = ?1 AND id != ?2",
        params![plan["date"].as_str(), plan["id"].as_str()],
    )
    .map_err(|e| e.to_string())?;
    upsert(conn, &DAY_PLANS, plan)
}

// ── Calendar Blocks ───────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_blocks(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &CALENDAR_BLOCKS))
}

#[tauri::command]
pub fn upsert_block(state: State<DbState>, block: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &CALENDAR_BLOCKS, &block))
}

#[tauri::command]
pub fn delete_block(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &CALENDAR_BLOCKS, &id))
}

// ── Appointments ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_termine(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &TERMINE))
}

#[tauri::command]
pub fn upsert_termin(state: State<DbState>, termin: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &TERMINE, &termin))
}

#[tauri::command]
pub fn delete_termin(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &TERMINE, &id))
}

// ── Weekly Goals ──────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_goals(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &WEEKLY_GOALS))
}

#[tauri::command]
pub fn upsert_goal(state: State<DbState>, goal: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &WEEKLY_GOALS, &goal))
}

#[tauri::command]
pub fn delete_goal(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &WEEKLY_GOALS, &id))
}

// ── Week Plans ────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_week_plans(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &WEEK_PLANS))
}

#[tauri::command]
pub fn upsert_week_plan(state: State<DbState>, plan: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &WEEK_PLANS, &plan))
}

// ── Daily Notes ───────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_notes(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &DAILY_NOTES))
}

#[tauri::command]
pub fn upsert_note(state: State<DbState>, note: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &DAILY_NOTES, &note))
}

// ── Invoices ──────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_invoices(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &INVOICES))
}

#[tauri::command]
pub fn upsert_invoice(state: State<DbState>, invoice: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &INVOICES, &invoice))
}

#[tauri::command]
pub fn delete_invoice(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &INVOICES, &id))
}

// ── Project Templates ─────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_templates(state: State<DbState>) -> Result<Vec<Value>, String> {
    with_db(state, |conn| list(conn, &PROJECT_TEMPLATES))
}

#[tauri::command]
pub fn upsert_template(state: State<DbState>, template: Value) -> Result<(), String> {
    with_db(state, |conn| upsert(conn, &PROJECT_TEMPLATES, &template))
}

#[tauri::command]
pub fn delete_template(state: State<DbState>, id: String) -> Result<(), String> {
    with_db(state, |conn| delete(conn, &PROJECT_TEMPLATES, &id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn db() -> rusqlite::Connection {
        let mut conn = rusqlite::Connection::open_in_memory().unwrap();
        crate::commands::database::init_schema(&mut conn).unwrap();
        conn
    }

    #[test]
    fn list_skips_rows_with_invalid_json() {
        let conn = db();
        conn.execute("INSERT INTO clients (id, data) VALUES ('a', '{\"id\":\"a\"}')", []).unwrap();
        conn.execute("INSERT INTO clients (id, data) VALUES ('b', 'not json')", []).unwrap();
        let rows = list(&conn, &CLIENTS).unwrap();
        assert_eq!(rows, vec![json!({"id": "a"})]);
    }

    #[test]
    fn deleting_a_billing_item_removes_its_links_together() {
        let mut conn = db();
        conn.execute("INSERT INTO billing_items (id, data, project_id) VALUES ('b', '{}', 'p')", []).unwrap();
        conn.execute("INSERT INTO billing_item_tasks VALUES ('b', 't', 'x')", []).unwrap();
        delete_billing_item_in(&mut conn, "b").unwrap();
        let items: i64 = conn.query_row("SELECT COUNT(*) FROM billing_items", [], |r| r.get(0)).unwrap();
        let links: i64 = conn.query_row("SELECT COUNT(*) FROM billing_item_tasks", [], |r| r.get(0)).unwrap();
        assert_eq!((items, links), (0, 0));
    }

    #[test]
    fn day_plan_upsert_handles_conflicts_by_date_and_by_id() {
        let conn = db();
        upsert_day_plan_in(&conn, &json!({"id": "p1", "date": "2026-11-12", "v": 1})).unwrap();
        // same id, new date: moves the plan
        upsert_day_plan_in(&conn, &json!({"id": "p1", "date": "2026-11-13", "v": 2})).unwrap();
        // same date, other id: replaces the plan of that day
        upsert_day_plan_in(&conn, &json!({"id": "p2", "date": "2026-11-13", "v": 3})).unwrap();
        let rows = list(&conn, &DAY_PLANS).unwrap();
        assert_eq!(rows, vec![json!({"id": "p2", "date": "2026-11-13", "v": 3})]);
    }

    #[test]
    fn upsert_fills_the_extracted_columns_and_replaces_by_key() {
        let conn = db();
        upsert(&conn, &TASKS, &json!({"id": "t", "status": "todo", "projectId": "p"})).unwrap();
        upsert(&conn, &TASKS, &json!({"id": "t", "status": "done", "plannedDate": "2026-11-12"})).unwrap();
        let row: (String, Option<String>, String) = conn
            .query_row("SELECT status, project_id, planned_date FROM tasks", [], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })
            .unwrap();
        assert_eq!(row, ("done".into(), None, "2026-11-12".into()));

        upsert(&conn, &TIME_ENTRIES, &json!({"id": "e", "isRunning": true})).unwrap();
        let running: i64 = conn.query_row("SELECT is_running FROM time_entries", [], |r| r.get(0)).unwrap();
        assert_eq!(running, 1);

        upsert(&conn, &WEEK_PLANS, &json!({"weekStart": "2026-11-09", "focusProjectIds": []})).unwrap();
        upsert(&conn, &WEEK_PLANS, &json!({"weekStart": "2026-11-09", "focusProjectIds": ["p"]})).unwrap();
        assert_eq!(
            list(&conn, &WEEK_PLANS).unwrap(),
            vec![json!({"weekStart": "2026-11-09", "focusProjectIds": ["p"]})]
        );
        assert!(upsert(&conn, &TASKS, &json!({"title": "x"})).unwrap_err().contains("missing id"));
        assert!(upsert(&conn, &BILLING_ITEMS, &json!({"id": "b"})).is_err());
    }
}
