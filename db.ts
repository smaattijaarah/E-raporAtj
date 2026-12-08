import fs from 'fs';
import path from 'path';
import os from 'os';
import { AppDatabase } from './types';
import { initialDatabase } from './seed';

// Local project path
const LOCAL_DB_DIR = path.join(process.cwd(), 'data');
const LOCAL_DB_PATH = path.join(LOCAL_DB_DIR, 'eraport-db.json');

// Serverless / Lambda writable temporary path (Vercel allows writing to /tmp)
const TMP_DB_PATH = path.join(os.tmpdir(), 'eraport-db.json');

// In-memory cache for fast access and fallback
let inMemoryDb: AppDatabase | null = null;

export function getDatabase(): AppDatabase {
  if (inMemoryDb) {
    return inMemoryDb;
  }

  // 1. Try reading from tmp directory (if previously written in warm container)
  try {
    if (fs.existsSync(TMP_DB_PATH)) {
      const raw = fs.readFileSync(TMP_DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as AppDatabase;
      inMemoryDb = { ...initialDatabase, ...parsed };
      return inMemoryDb;
    }
  } catch (err) {
    console.warn('Could not read from TMP_DB_PATH:', err);
  }

  // 2. Try reading from local project path (data/eraport-db.json)
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as AppDatabase;
      inMemoryDb = { ...initialDatabase, ...parsed };
      return inMemoryDb;
    }
  } catch (err) {
    console.warn('Could not read from LOCAL_DB_PATH:', err);
  }

  // 3. Fallback to initial database
  inMemoryDb = initialDatabase;
  return initialDatabase;
}

export function saveDatabase(db: AppDatabase): AppDatabase {
  inMemoryDb = db;

  // Try saving to local directory first (works in local development)
  let savedLocally = false;
  try {
    if (!fs.existsSync(LOCAL_DB_DIR)) {
      fs.mkdirSync(LOCAL_DB_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
    savedLocally = true;
  } catch (err: any) {
    // EROFS happens on Vercel / AWS Lambda where /var/task is read-only
    // We safely catch and proceed to writable /tmp
  }

  // If local saving failed or on serverless, save to writable /tmp directory
  if (!savedLocally) {
    try {
      fs.writeFileSync(TMP_DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
    } catch (tmpErr) {
      console.warn('Could not write to TMP_DB_PATH, maintaining in-memory state only:', tmpErr);
    }
  }

  return db;
}

export function resetDatabase(): AppDatabase {
  inMemoryDb = initialDatabase;
  try {
    saveDatabase(initialDatabase);
  } catch (err) {
    console.warn('Error during resetDatabase:', err);
  }
  return initialDatabase;
}
