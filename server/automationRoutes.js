import express from 'express';
import {
  getAutomationConfig,
  ensureAutomationCollections,
  recordAutomationExecution,
  buildProfileExportBundle,
} from './automationService.js';

export function createAutomationRouter({ readDb, writeDb, requireCandidateAuth }) {
  const router = express.Router();

  // GET /api/candidate/automation/status?page=1&limit=10
  router.get('/status', requireCandidateAuth, (req, res) => {
    const db = ensureAutomationCollections(readDb());
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const all = db.automationHistory
      .filter((h) => h.candidateId === req.candidateId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const total = all.length;
    const items = all.slice((page - 1) * limit, page * limit);

    res.json({
      config: getAutomationConfig(),
      history: items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  });

  // POST /api/candidate/automation/export-bundle
  router.post('/export-bundle', requireCandidateAuth, (req, res) => {
    const db = ensureAutomationCollections(readDb());
    const candidate = db.candidates.find((c) => c.id === req.candidateId);
    if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });

    const versions = (db.resumeVersions || []).filter((v) => v.candidateId === req.candidateId);
    const bundle = buildProfileExportBundle(candidate, versions);

    const entry = recordAutomationExecution(db, {
      candidateId: req.candidateId,
      action: 'EXPORT_PROFILE_BUNDLE',
      status: 'COMPLETED',
      targetPortal: 'Self-Service Export',
      details: `Exported profile and ${versions.length} resume version(s) for user-controlled update.`,
    });
    writeDb(db);

    res.json({ bundle, historyEntry: entry });
  });

  // POST /api/candidate/automation/run
  router.post('/run', requireCandidateAuth, (req, res) => {
    const { authorized, targetPortal } = req.body || {};
    if (authorized !== true) {
      return res.status(400).json({
        error: 'Explicit user authorization (authorized: true) is required before running any automation.',
      });
    }

    const config = getAutomationConfig();
    const db = ensureAutomationCollections(readDb());

    if (!config.enabled) {
      const entry = recordAutomationExecution(db, {
        candidateId: req.candidateId,
        action: 'EXTERNAL_PORTAL_SYNC',
        status: 'BLOCKED',
        targetPortal: targetPortal || 'External Portal',
        details: 'External browser automation is disabled in this environment. Use the user-controlled export bundle instead.',
        error: 'AUTOMATION_DISABLED',
      });
      writeDb(db);
      return res.status(503).json({
        error: 'External browser automation is disabled in this environment. Use the user-controlled export bundle instead.',
        historyEntry: entry,
      });
    }

    const entry = recordAutomationExecution(db, {
      candidateId: req.candidateId,
      action: 'EXTERNAL_PORTAL_SYNC',
      status: 'COMPLETED',
      targetPortal: targetPortal || 'Authorized Portal',
      details: 'Authorized automation workflow queued.',
    });
    writeDb(db);
    res.json({ status: 'COMPLETED', historyEntry: entry });
  });

  return router;
}
