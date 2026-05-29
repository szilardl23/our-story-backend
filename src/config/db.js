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

    await db.exec(`
      CREATE TABLE IF NOT EXISTS encounters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS session_timeline (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('summary', 'encounter')),
        ref_id INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS encounter_participants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        encounter_id INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN('monster', 'character', 'summon')),
        ref_id TEXT, 
        name TEXT NOT NULL,
        initiative INTEGER NOT NULL,
        FOREIGN KEY (encounter_id) REFERENCES encounters(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS session_map_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        character_id INTEGER,
        name TEXT NOT NULL,
        size TEXT NOT NULL,
        color TEXT NOT NULL,
        x REAL NOT NULL DEFAULT 8,
        y REAL NOT NULL DEFAULT 8,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME,
        FOREIGN KEY (session_id) REFERENCES sessions(id),
        FOREIGN KEY (character_id) REFERENCES characters(id)
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS session_maps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        map_image_url TEXT NOT NULL,
        explored_cells TEXT DEFAULT '[]',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS session_map_walls (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        map_id INTEGER NOT NULL,
        x1 REAL NOT NULL,
        y1 REAL NOT NULL,
        x2 REAL NOT NULL,
        y2 REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS campaign_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        frame TEXT NOT NULL,
        image_url TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS token_statuses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token_id INTEGER NOT NULL,
        condition_index TEXT NOT NULL,
        condition_name TEXT NOT NULL,
        condition_color TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(token_id, condition_index),
        FOREIGN KEY(token_id) REFERENCES session_map_tokens(id) ON DELETE CASCADE  
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS homebrew_monsters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL, 
        monster_data TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE      
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS homebrew_spells (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL, 
        spell_data TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE      
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS homebrew_equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL, 
        equipment_data TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE      
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS dm_assistant_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(session_id) REFERENCES session(id) ON DELETE CASCADE      
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS session_recaps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id INTEGER NOT NULL,
        campaign_id INTEGER NOT NULL,
        recap TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(session_id),
        FOREIGN KEY(session_id) REFERENCES session(id) ON DELETE CASCADE,
        FOREIGN KEY(campaign_id) REFERENCES campaign(id) ON DELETE CASCADE      
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS npc_memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign_id INTEGER NOT NULL,
        npc_name TEXT NOT NULL,
        memory TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.exec(`
      CREATE TABLE IF NOT EXISTS user_ai_settings (
        user_id INTEGER PRIMARY KEY,
        provider TEXT NOT NULL DEFAULT 'ollama',
        base_url TEXT,
        model TEXT NOT NULL DEFAULT 'llama3',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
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
    await addColumn(
      "session_map_tokens",
      "token_type",
      "TEXT DEFAULT 'character'",
    );
    await addColumn("session_map_tokens", "owner_user_id", "INTEGER");
    await addColumn("sessions", "map_image_url", "TEXT");
    await addColumn("sessions", "explored_cells", "TEXT DEFAULT '[]'");
    await addColumn("sessions", "dm_notes", "TEXT DEFAULT ''");
    await addColumn("session_map_tokens", "hidden_by_user_id", "INTEGER");
    await addColumn("sessions", "active_map_id", "INTEGER");
    await addColumn("session_map_tokens", "map_id", "INTEGER");
    await addColumn(
      "session_maps",
      "explored_vision_paths",
      "TEXT DEFAULT '[]'",
    );
    await addColumn(
      "session_maps",
      "explored_vision_snapshots",
      "TEXT DEFAULT '[]'",
    );
    await addColumn("session_map_tokens", "campaign_token_id", "INTEGER");
    await addColumn("characters", "background", "TEXT");
    await addColumn("characters", "alignment", "TEXT");
    await addColumn("characters", "max_hp", "INTEGER");
    await addColumn("characters", "skills", "TEXT");
    await addColumn("characters", "saving_throws", "TEXT");
    await addColumn("characters", "personality", "TEXT");
    await addColumn("characters", "equipment", "TEXT");
    await addColumn("characters", "spells", "TEXT");
    await addColumn("characters", "spellcasting_class", "TEXT");
    await addColumn("characters", "spellcasting_ability", "TEXT");
    await addColumn("characters", "spell_save_dc", "TEXT");
    await addColumn("characters", "spell_attack_bonus", "TEXT");
    await addColumn("characters", "equipment_items", "TEXT");
    await addColumn("user_ai_settings", "api_key", "TEXT");
    await addColumn("user_ai_settings", "provider", "TEXT DEFAULT 'ollama'");

    await migrateEncounterParticipantsTypeConstraint();
  }

  return db;
}

export const getDB = () => {
  if (!db) {
    throw new Error("DB not initialized");
  }

  return db;
};

const addColumn = async (table, column, type) => {
  const columns = await db.all(`PRAGMA table_info(${table})`);

  const exists = columns.some((col) => col.name === column);

  if (!exists) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
};

const migrateEncounterParticipantsTypeConstraint = async () => {
  const table = await db.get(
    `
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table'
    AND name = 'encounter_participants'`,
  );

  if (!table?.sql) return;

  if (table.sql.includes("'summon'")) return;

  await db.exec(`
    PRAGMA foreign_keys = OFF;
    
    ALTER TABLE encounter_participants RENAME TO encounter_participants_old;
    
    CREATE TABLE encounter_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      encounter_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN('monster', 'character', 'summon')),
      ref_id TEXT,
      name TEXT NOT NULL,
      initiative INTEGER NOT NULL,
      FOREIGN KEY (encounter_id) REFERENCES encounters(id)
    );
      
    INSERT INTO encounter_participants (
      id,
      encounter_id,
      type,
      ref_id,
      name,
      initiative  
    )
    SELECT 
      id,
      encounter_id,
      type,
      ref_id,
      name,
      initiative
    FROM encounter_participants_old;
    
    DROP TABLE encounter_participants_old;
    
    PRAGMA foreign_keys = ON;
    `);
};
