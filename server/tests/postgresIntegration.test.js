import test from 'node:test';
import assert from 'node:assert/strict';
import { pool, checkPostgresHealth, initPostgresSchema, closePostgresPool } from '../db/postgres.js';
import { runMigrations } from '../db/migrate.js';

test.after(async () => {
  await closePostgresPool();
});

test('PostgreSQL connects and passes health check', async () => {
  const health = await checkPostgresHealth();
  assert.equal(health.connected, true);
  assert.ok(health.serverTime);
});

test('PostgreSQL schema and migrations 001 + 002 are applied', async () => {
  await initPostgresSchema();
  const mig = await runMigrations('up');
  assert.equal(mig.ok, true);

  const expectedTables = [
    'portal_state',
    'candidates',
    'candidate_resumes',
    'companies',
    'company_users',
    'jobs',
    'applications',
    'interviews',
    'roles',
    'permissions',
    'user_roles',
    'sessions',
    'password_resets',
    'otp_verifications',
    'candidate_education',
    'candidate_experience',
    'candidate_skills',
    'company_profiles',
    'company_members',
    'recruiter_profiles',
    'job_categories',
    'job_skills',
    'job_alerts',
    'notifications',
    'conversations',
    'messages',
    'subscription_plans',
    'company_subscriptions',
    'payments',
    'invoices',
    'transactions',
    'admin_activities',
    'audit_logs',
    'platform_settings',
  ];

  const res = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
  );
  const existing = new Set(res.rows.map((r) => r.tablename));
  for (const t of expectedTables) {
    assert.ok(existing.has(t), `Expected table ${t} to exist in PostgreSQL`);
  }
});

test('portal_state upsert and read work atomically', async () => {
  const testKey = '__test_integration_key__';
  const payload = { ok: true, count: 42 };
  await pool.query(
    `INSERT INTO portal_state (key, data, version, updated_at)
     VALUES ($1, $2::jsonb, 1, NOW())
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, version = portal_state.version + 1`,
    [testKey, JSON.stringify(payload)]
  );
  const res = await pool.query('SELECT data, version FROM portal_state WHERE key = $1', [testKey]);
  assert.equal(res.rows.length, 1);
  assert.deepEqual(res.rows[0].data, payload);
  await pool.query('DELETE FROM portal_state WHERE key = $1', [testKey]);
});
