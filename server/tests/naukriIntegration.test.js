import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAutomationConfig,
  ensureAutomationCollections,
  recordAutomationExecution,
  buildProfileExportBundle,
} from '../automationService.js';

test('getAutomationConfig defaults to user_controlled_export when disabled', () => {
  const prev = process.env.ENABLE_BROWSER_AUTOMATION;
  delete process.env.ENABLE_BROWSER_AUTOMATION;
  const cfg = getAutomationConfig();
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.mode, 'user_controlled_export');
  if (prev !== undefined) process.env.ENABLE_BROWSER_AUTOMATION = prev;
});

test('recordAutomationExecution appends history entry with timestamp', () => {
  const db = { candidates: [] };
  ensureAutomationCollections(db);
  const entry = recordAutomationExecution(db, {
    candidateId: 'cand-1',
    action: 'EXPORT_PROFILE_BUNDLE',
    status: 'COMPLETED',
    targetPortal: 'Self-Service Export',
    details: 'Exported bundle',
  });
  assert.equal(db.automationHistory.length, 1);
  assert.equal(entry.candidateId, 'cand-1');
  assert.equal(entry.status, 'COMPLETED');
  assert.ok(entry.createdAt);
});

test('buildProfileExportBundle sanitizes and includes candidate and resume metadata', () => {
  const bundle = buildProfileExportBundle(
    {
      fullName: 'Ananya Sharma',
      email: 'ananya@example.com',
      mobile: '9876543210',
      skills: ['React', 'Node.js'],
      passwordHash: 'secret-should-not-appear',
    },
    [{ id: 'ver-1', originalFileName: 'Resume.pdf', versionNumber: 1, createdAt: '2026-01-01T00:00:00Z' }]
  );
  assert.equal(bundle.candidate.fullName, 'Ananya Sharma');
  assert.equal('passwordHash' in bundle.candidate, false);
  assert.equal(bundle.resumes.length, 1);
  assert.equal(bundle.resumes[0].fileName, 'Resume.pdf');
});
