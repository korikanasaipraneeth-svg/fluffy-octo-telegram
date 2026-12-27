import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from project root if DATABASE_URL is not already set
if (!process.env.DATABASE_URL) {
  const envPath = path.resolve(__dirname, '../../.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

const DATABASE_URL = process.env.DATABASE_URL || '';

export const pool = DATABASE_URL
  ? new Pool({
      connectionString: DATABASE_URL,
      ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
      max: Number(process.env.PG_POOL_MAX || 20),
      idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT_MS || 30000),
      connectionTimeoutMillis: Number(process.env.PG_CONN_TIMEOUT_MS || 5000),
    })
  : null;

if (pool) {
  pool.on('error', (err) => {
    console.error('[postgres] Unexpected idle client error:', err?.message || err);
  });
}

export async function closePostgresPool() {
  if (pool) {
    await pool.end();
  }
}

export async function initPostgresSchema() {
  if (!pool) return { connected: false, reason: 'DATABASE_URL not set; using local JSON store.' };
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(sql);
  return { connected: true };
}

export async function checkPostgresHealth() {
  if (!pool) {
    return {
      connected: false,
      state: 'Disconnected',
      reason: 'DATABASE_URL not configured',
    };
  }
  try {
    const res = await pool.query('SELECT 1 AS ok, NOW() AS now, current_database() AS database');
    const row = res.rows[0] || {};
    return {
      connected: true,
      state: 'Connected',
      database: row.database || null,
      serverTime: row.now,
      pool: {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount,
      },
    };
  } catch (err) {
    const code = err?.code || '';
    let state = 'Query failed';
    if (code === '28P01' || code === '28000') state = 'Authentication failed';
    else if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT' || code === '3D000') {
      state = 'Database unavailable';
    }
    return {
      connected: false,
      state,
      code: code || undefined,
    };
  }
}
