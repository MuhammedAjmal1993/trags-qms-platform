// Versioned schema. Each entry runs once, in order, recorded in schema_migrations.
// The worker applies pending migrations on the first request of each isolate,
// so every deploy carries its own database upgrade.
export const MIGRATIONS: { id: number; sql: string[] }[] = [
  {
    id: 1,
    sql: [
      `CREATE TABLE IF NOT EXISTS roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        permissions TEXT NOT NULL DEFAULT '{}',
        is_system INTEGER NOT NULL DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        title TEXT,
        site TEXT,
        role_id INTEGER NOT NULL REFERENCES roles(id),
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        must_change_pw INTEGER NOT NULL DEFAULT 1,
        failed_logins INTEGER NOT NULL DEFAULT 0,
        locked_until TEXT,
        last_login TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        ip TEXT, ua TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
      `CREATE TABLE IF NOT EXISTS work_orders (
        won TEXT PRIMARY KEY,
        client TEXT, project_no TEXT, contract_no TEXT, title TEXT,
        project_name TEXT, location TEXT, project_manager TEXT, qc_lead TEXT,
        status TEXT DEFAULT 'Active', start_date TEXT, end_date TEXT,
        health_override TEXT, notes TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS registers (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        module TEXT NOT NULL,
        sort INTEGER NOT NULL DEFAULT 0,
        config TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        register TEXT NOT NULL REFERENCES registers(code),
        uid TEXT, row_key TEXT, seq REAL,
        won TEXT, client TEXT, status TEXT,
        category TEXT, sub_category TEXT, ext_int TEXT, finding_type TEXT,
        report_no TEXT, process TEXT, criticality TEXT,
        plan_date TEXT, actual_date TEXT, close_date TEXT, due_date TEXT,
        num1 REAL, num2 REAL, num3 REAL, num4 REAL,
        data TEXT NOT NULL DEFAULT '{}',
        source TEXT, upload_id INTEGER,
        deleted INTEGER NOT NULL DEFAULT 0,
        created_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_by INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS ix_records_reg ON records(register, deleted, seq)`,
      `CREATE INDEX IF NOT EXISTS ix_records_won ON records(won, register)`,
      `CREATE INDEX IF NOT EXISTS ix_records_uid ON records(register, uid)`,
      `CREATE INDEX IF NOT EXISTS ix_records_key ON records(register, row_key)`,
      `CREATE INDEX IF NOT EXISTS ix_records_report ON records(report_no)`,
      `CREATE TABLE IF NOT EXISTS record_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        record_id INTEGER NOT NULL, register TEXT NOT NULL,
        action TEXT NOT NULL, changes TEXT, user_id INTEGER, user_name TEXT,
        at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS ix_hist_rec ON record_history(record_id)`,
      `CREATE TABLE IF NOT EXISTS attachments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        record_id INTEGER, register TEXT, r2_key TEXT NOT NULL, filename TEXT,
        mime TEXT, size INTEGER, uploaded_by INTEGER,
        uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS ix_att_rec ON attachments(record_id)`,
      `CREATE TABLE IF NOT EXISTS numbering_series (
        code TEXT PRIMARY KEY, label TEXT NOT NULL, pattern TEXT NOT NULL,
        register TEXT, field TEXT, reset_yearly INTEGER NOT NULL DEFAULT 1,
        pad INTEGER NOT NULL DEFAULT 3, active INTEGER NOT NULL DEFAULT 1
      )`,
      `CREATE TABLE IF NOT EXISTS counters (
        series TEXT NOT NULL, year INTEGER NOT NULL, last INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (series, year)
      )`,
      `CREATE TABLE IF NOT EXISTS uploads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT, r2_key TEXT, mime TEXT, size INTEGER,
        kind TEXT, status TEXT NOT NULL DEFAULT 'received',
        target_register TEXT, won TEXT,
        text_content TEXT, extracted TEXT, result TEXT, error TEXT,
        uploaded_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')),
        applied_at TEXT, applied_by INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS documents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_no TEXT, title TEXT NOT NULL, level INTEGER NOT NULL DEFAULT 2,
        category TEXT NOT NULL DEFAULT 'Procedure', entity TEXT, owner TEXT,
        status TEXT NOT NULL DEFAULT 'Current', issue_no TEXT,
        expiry_date TEXT, review_date TEXT, notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), created_by INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS document_revisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        rev TEXT NOT NULL, rev_date TEXT, r2_key TEXT, filename TEXT, mime TEXT, size INTEGER,
        change_summary TEXT, is_current INTEGER NOT NULL DEFAULT 1,
        uploaded_by INTEGER, uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS ix_docrev ON document_revisions(document_id)`,
      `CREATE TABLE IF NOT EXISTS objectives (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        year INTEGER NOT NULL, ref TEXT, objective TEXT NOT NULL, kpi TEXT,
        target TEXT, unit TEXT, direction TEXT DEFAULT '>=', frequency TEXT,
        owner TEXT, department TEXT, metric TEXT,
        monthly TEXT NOT NULL DEFAULT '{}', status TEXT, remarks TEXT,
        sort INTEGER DEFAULT 0
      )`,
      `CREATE TABLE IF NOT EXISTS signoffs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject TEXT NOT NULL, subject_ref TEXT NOT NULL, role TEXT NOT NULL,
        user_id INTEGER, name TEXT, title TEXT, comment TEXT, r2_key TEXT,
        signed_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS plans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL, year INTEGER, title TEXT NOT NULL, won TEXT,
        doc_no TEXT, rev TEXT, status TEXT DEFAULT 'Draft',
        r2_key TEXT, filename TEXT, notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')), created_by INTEGER
      )`,
      `CREATE TABLE IF NOT EXISTS audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER, user_name TEXT, action TEXT NOT NULL,
        entity TEXT, entity_id TEXT, detail TEXT, ip TEXT,
        at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS templates (
        code TEXT PRIMARY KEY, label TEXT NOT NULL, kind TEXT NOT NULL,
        r2_key TEXT, filename TEXT, field_map TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
    ],
  },
  {
    id: 2,
    sql: [
      `CREATE TABLE IF NOT EXISTS file_meta (key TEXT PRIMARY KEY, mime TEXT, size INTEGER, chunks INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS file_chunks (key TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB, PRIMARY KEY (key, idx))`,
      `CREATE INDEX IF NOT EXISTS ix_att_reg ON attachments(register, mime)`,
    ],
  },
  {
    id: 3,
    sql: [
      `CREATE TABLE IF NOT EXISTS submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending',
        data TEXT NOT NULL DEFAULT '{}', photos TEXT NOT NULL DEFAULT '[]', ip TEXT,
        reviewed_by INTEGER, reviewed_at TEXT, record_id INTEGER, review_note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`,
      `CREATE INDEX IF NOT EXISTS ix_sub_status ON submissions(status)`,
      `CREATE TABLE IF NOT EXISTS rate_limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, window TEXT NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS api_cache (k TEXT PRIMARY KEY, v INTEGER NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `INSERT OR IGNORE INTO settings (key, value) VALUES ('data_version', '1')`,
      `INSERT OR IGNORE INTO settings (key, value) VALUES ('public_tagline', 'Quality you can verify, on every work order.')`,
      `INSERT OR IGNORE INTO settings (key, value) VALUES ('public_show_stats', 'Yes')`,
    ],
  },
  {
    id: 4,
    sql: [
      `DROP INDEX IF EXISTS ix_records_uid`,
      `CREATE INDEX IF NOT EXISTS ix_records_uid ON records(register, uid) WHERE uid IS NOT NULL`,
    ],
  },
  {
    // Text passages of the ISO QMS documents, for the assistant. vec is filled in by the background job.
    id: 5,
    sql: [
      `CREATE TABLE IF NOT EXISTS doc_chunks (id INTEGER PRIMARY KEY AUTOINCREMENT, document_id INTEGER NOT NULL, page INTEGER NOT NULL, text TEXT NOT NULL, vec BLOB)`,
      `CREATE INDEX IF NOT EXISTS ix_chunk_todo ON doc_chunks(id) WHERE vec IS NULL`,
    ],
  },
  {
    // Meaning vectors of register records, for the assistant's semantic search (filled by the background job).
    // One row per record. rec_redo lists records whose text changed after they were embedded.
    id: 6,
    sql: [
      // h0..h11: the sign bits of the 384 dimensions (first-pass match in the worker, a few numbers per record); vec: the full vector, used only to re-rank the best few.
      `CREATE TABLE IF NOT EXISTS rec_vec (register TEXT NOT NULL, record_id INTEGER NOT NULL, h0 INTEGER, h1 INTEGER, h2 INTEGER, h3 INTEGER, h4 INTEGER, h5 INTEGER, h6 INTEGER, h7 INTEGER, h8 INTEGER, h9 INTEGER, h10 INTEGER, h11 INTEGER, vec BLOB NOT NULL, PRIMARY KEY (register, record_id)) WITHOUT ROWID`,
      `CREATE TABLE IF NOT EXISTS rec_redo (id INTEGER PRIMARY KEY)`,
      `CREATE TRIGGER IF NOT EXISTS trg_rec_text_changed AFTER UPDATE OF data ON records WHEN OLD.data IS NOT NEW.data AND NEW.deleted = 0
        BEGIN INSERT OR IGNORE INTO rec_redo (id) SELECT NEW.id WHERE EXISTS (SELECT 1 FROM rec_vec WHERE register = NEW.register AND record_id = NEW.id); END`,
    ],
  },
  {
    // Monthly QA/QC Report: the plan of the month as saved on the 1st, QA/QC's own words, and issued reports (never changed).
    id: 7,
    sql: [
      `CREATE TABLE IF NOT EXISTS report_baseline (month TEXT PRIMARY KEY, items TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS report_text (month TEXT NOT NULL, field TEXT NOT NULL, value TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (month, field)) WITHOUT ROWID`,
      `CREATE TABLE IF NOT EXISTS report_issue (id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, issue_no INTEGER NOT NULL, cutoff TEXT NOT NULL, figures TEXT NOT NULL, lists TEXT NOT NULL, texts TEXT NOT NULL, template_rev TEXT, r2_key TEXT, issued_by TEXT, issued_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (month, issue_no))`,
    ],
  },
  {
    // Digital format library: approval of each format revision, and the forms filled on screen.
    id: 8,
    sql: [
      `CREATE TABLE IF NOT EXISTS format_status (format_id TEXT PRIMARY KEY, rev INTEGER NOT NULL, status TEXT NOT NULL, set_by TEXT, set_at TEXT NOT NULL DEFAULT (datetime('now'))) WITHOUT ROWID`,
      `CREATE TABLE IF NOT EXISTS format_records (id INTEGER PRIMARY KEY AUTOINCREMENT, format_id TEXT NOT NULL, revision INTEGER NOT NULL, name TEXT, won TEXT, source TEXT, data TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_by TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')), deleted INTEGER NOT NULL DEFAULT 0)`,
      `CREATE INDEX IF NOT EXISTS ix_format_records ON format_records(format_id, updated_at) WHERE deleted = 0`,
    ],
  },
  {
    // Which registers changed: raised by the database itself, so no way of writing can be forgotten. Pages recount only those.
    id: 9,
    sql: [
      `CREATE TABLE IF NOT EXISTS register_versions (register TEXT PRIMARY KEY, v INTEGER NOT NULL) WITHOUT ROWID`,
      "DELETE FROM api_cache", // answers stored in the older way
      ...[['INSERT', ['NEW']], ['UPDATE', ['NEW', 'OLD']], ['DELETE', ['OLD']]].map(([on, rows]) => `CREATE TRIGGER IF NOT EXISTS trg_register_${String(on).toLowerCase()} AFTER ${on} ON records
        BEGIN ${(rows as string[]).map((r, i) => `INSERT INTO register_versions (register, v) SELECT ${r}.register, 1 ${i ? 'WHERE OLD.register <> NEW.register' : 'WHERE 1'} ON CONFLICT(register) DO UPDATE SET v = v + 1;`).join(' ')} END`),
    ],
  },
  {
    // Stage 3 of the platform: links between records, projects of a user, and entries that are sent twice.
    id: 10,
    sql: [
      // Ids change when a register is loaded again, so a link also keeps the number of each record (see shared/links.ts).
      `CREATE TABLE IF NOT EXISTS record_links (id INTEGER PRIMARY KEY AUTOINCREMENT, from_id INTEGER NOT NULL, from_reg TEXT NOT NULL, from_key TEXT NOT NULL, to_id INTEGER NOT NULL, to_reg TEXT NOT NULL, to_key TEXT NOT NULL, kind TEXT NOT NULL, note TEXT, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE (from_id, to_id, kind))`,
      `CREATE INDEX IF NOT EXISTS ix_links_to ON record_links(to_id)`,
      `CREATE INDEX IF NOT EXISTS ix_links_fkey ON record_links(from_reg, from_key)`,
      `CREATE INDEX IF NOT EXISTS ix_links_tkey ON record_links(to_reg, to_key)`,
      // Used by the links that follow from an equal number. The queries must repeat these expressions exactly.
      `CREATE INDEX IF NOT EXISTS ix_link_report ON records(register, UPPER(TRIM(report_no))) WHERE register IN ('AUD','FND','CAI')`,
      `CREATE INDEX IF NOT EXISTS ix_link_finding ON records(UPPER(TRIM(json_extract(data,'$.finding_no')))) WHERE register = 'FND'`,
      `CREATE INDEX IF NOT EXISTS ix_link_training ON records(UPPER(TRIM(json_extract(data,'$.finding_ref')))) WHERE register = 'TRN'`,
      `CREATE INDEX IF NOT EXISTS ix_link_risk ON records(UPPER(TRIM(json_extract(data,'$.risk_ref')))) WHERE register = 'FND'`,
      // The projects (WONs) a user may see, as a JSON list. NULL = all projects.
      `ALTER TABLE users ADD COLUMN wons TEXT`,
      `CREATE TABLE IF NOT EXISTS create_requests (id TEXT PRIMARY KEY, record_id INTEGER, hash TEXT, at TEXT NOT NULL) WITHOUT ROWID`,
    ],
  },
  {
    // Fingerprint and Face ID sign-in (worker/passkey.ts).
    id: 11,
    sql: [
      `CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, public_key BLOB NOT NULL, counter INTEGER NOT NULL DEFAULT 0, name TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), last_used TEXT)`,
      `CREATE INDEX IF NOT EXISTS ix_passkeys_user ON passkeys(user_id)`,
      `CREATE TABLE IF NOT EXISTS passkey_challenges (challenge TEXT PRIMARY KEY, purpose TEXT NOT NULL, user_id INTEGER, expires_at TEXT NOT NULL)`,
    ],
  },
];
