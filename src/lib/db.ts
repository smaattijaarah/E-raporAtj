import fs from 'fs';
import path from 'path';
import { AppDatabase } from './types';
import { initialDatabase } from './seed';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DB_DIR, 'eraport-db.json');

export function getDatabase(): AppDatabase {
  try {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      fs.writeFileSync(DB_PATH, JSON.stringify(initialDatabase, null, 2), 'utf-8');
      return initialDatabase;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as AppDatabase;
    return {
      ...initialDatabase,
      ...parsed,
    };
  } catch (err) {
    console.error('Error reading database:', err);
    return initialDatabase;
  }
}

export function saveDatabase(db: AppDatabase): AppDatabase {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
  return db;
}

export function resetDatabase(): AppDatabase {
  return saveDatabase(initialDatabase);
}
