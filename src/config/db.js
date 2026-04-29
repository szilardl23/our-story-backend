import sqlite3 from "sqlite3";
import { open } from "sqlite";

let db;

export async function initDB() {
  if (!db) {
    db = await open({
      filename: "./database.db",
      driver: sqlite3.Database,
    });

    await db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS characters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        race TEXT NOT NULL,
        character_class TEXT NOT NULL
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        overview TEXT,
        invite_token TEXT UNIQUE,
        created_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        is_active INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS campaign_characters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        character_id INTEGER NOT NULL,
        UNIQUE(campaign_id, character_id),
        FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
        FOREIGN KEY (character_id) REFERENCES characters(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS summaries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(id)
      )
    `);

    await addColumn("characters", "campaign", "TEXT");
    await addColumn("characters", "hp", "INTEGER");
    await addColumn("characters", "str", "INTEGER");
    await addColumn("characters", "dex", "INTEGER");
    await addColumn("characters", "con", "INTEGER");
    await addColumn("characters", "int", "INTEGER");
    await addColumn("characters", "wis", "INTEGER");
    await addColumn("characters", "cha", "INTEGER");
    await addColumn("characters", "user_id", "INTEGER");
    await addColumn("characters", "lvl", "INTEGER");
  }

  return db;
}

export function getDB() {
  if (!db) {
    throw new Error("DB not initialized");
  }

  return db;
}

async function addColumn(table, column, type) {
  const columns = await db.all(`PRAGMA table_info(${table})`);

  const exists = columns.some((col) => col.name === column);

  if (!exists) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}
