const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { ROLES, USER_STATUS } = require("./constants");
const { hashPassword } = require("./lib/passwords");

function initDatabase(config) {
  const fileBacked = config.dbFile !== ":memory:";
  if (fileBacked) {
    const dbDir = path.dirname(config.dbFile);
    fs.mkdirSync(dbDir, { recursive: true });
  }

  try {
    const db = createInitializedDatabase(config.dbFile);
    db.storageMode = fileBacked ? "file" : "memory";
    db.filePath = config.dbFile;
    seedDefaultAdmin(db, config.defaultAdmin);
    return db;
  } catch (error) {
    if (!fileBacked) {
      throw error;
    }

    console.warn(
      `Could not initialize SQLite file at '${config.dbFile}'. Falling back to in-memory DB.`,
      error.message
    );

    const fallbackDb = createInitializedDatabase(":memory:");
    fallbackDb.storageMode = "memory";
    fallbackDb.filePath = ":memory:";
    seedDefaultAdmin(fallbackDb, config.defaultAdmin);
    return fallbackDb;
  }
}

function createInitializedDatabase(dbFile) {
  const db = new DatabaseSync(dbFile);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('viewer', 'analyst', 'admin')),
      status TEXT NOT NULL CHECK(status IN ('active', 'inactive')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS financial_records (
      id TEXT PRIMARY KEY,
      amount REAL NOT NULL CHECK(amount > 0),
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      category TEXT NOT NULL,
      record_date TEXT NOT NULL,
      notes TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT NOT NULL,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL CHECK(action IN ('create', 'update', 'delete')),
      resource_type TEXT NOT NULL CHECK(resource_type IN ('user', 'record')),
      resource_id TEXT NOT NULL,
      details_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_records_date ON financial_records(record_date);
    CREATE INDEX IF NOT EXISTS idx_records_type ON financial_records(type);
    CREATE INDEX IF NOT EXISTS idx_records_category ON financial_records(category);
    CREATE INDEX IF NOT EXISTS idx_records_deleted_at ON financial_records(deleted_at);
    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
    CREATE INDEX IF NOT EXISTS idx_audit_resource_type ON audit_logs(resource_type);
    CREATE INDEX IF NOT EXISTS idx_audit_actor_user_id ON audit_logs(actor_user_id);
  `);

  return db;
}

function seedDefaultAdmin(db, adminConfig) {
  const countRow = db.prepare("SELECT COUNT(*) AS count FROM users").get();
  if (countRow.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const { passwordHash, salt } = hashPassword(adminConfig.password);
  db.prepare(
    `
    INSERT INTO users (id, name, email, password_hash, password_salt, role, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    randomUUID(),
    adminConfig.name,
    String(adminConfig.email).trim().toLowerCase(),
    passwordHash,
    salt,
    ROLES.ADMIN,
    USER_STATUS.ACTIVE,
    now,
    now
  );
}

module.exports = {
  initDatabase
};
