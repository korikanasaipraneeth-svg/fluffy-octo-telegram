import crypto from 'crypto';

/**
 * Isolated, user-authorized Profile Automation Service.
 * Replicates the lifecycle, timeout, retry, logging, and execution-history
 * concepts from the Naukri reference without storing third-party credentials
 * or bypassing CAPTCHA/MFA/bot protections.
 */
export function getAutomationConfig() {
  const enabled = process.env.ENABLE_BROWSER_AUTOMATION === 'true';
  return {
    enabled,
    mode: enabled ? 'browser_automation' : 'user_controlled_export',
    timeoutMs: Number(process.env.AUTOMATION_TIMEOUT_MS || 30000),
    maxRetries: Number(process.env.AUTOMATION_MAX_RETRIES || 2),
  };
}

export function ensureAutomationCollections(db) {
  db.profileUpdateHistory ||= [];
  db.resumeVersions ||= [];
  db.automationHistory ||= [];
  return db;
}

export function recordAutomationExecution(db, { candidateId, action, status, targetPortal, details, error = null }) {
  ensureAutomationCollections(db);
  const entry = {
    id: `auto-${crypto.randomUUID()}`,
    candidateId,
    action,
    status, // 'COMPLETED' | 'BLOCKED' | 'FAILED'
    targetPortal: targetPortal || 'JobPortal',
    details: details || '',
    error,
    createdAt: new Date().toISOString(),
  };
  db.automationHistory.push(entry);
  return entry;
}

export function buildProfileExportBundle(candidate, resumes = []) {
  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.0',
    candidate: {
      fullName: candidate.fullName || '',
      email: candidate.email || '',
      mobile: candidate.mobile || '',
      location: candidate.location || '',
      headline: candidate.headline || '',
      summary: candidate.summary || '',
      skills: Array.isArray(candidate.skills) ? candidate.skills : [],
      education: Array.isArray(candidate.education) ? candidate.education : [],
      experience: Array.isArray(candidate.experience) ? candidate.experience : [],
      linkedinUrl: candidate.linkedinUrl || '',
      githubUrl: candidate.githubUrl || '',
      portfolioUrl: candidate.portfolioUrl || '',
      updatedAt: candidate.updatedAt || null,
    },
    resumes: resumes.map((r) => ({
      id: r.id,
      fileName: r.originalFileName || r.fileName || 'resume.pdf',
      versionNumber: r.versionNumber || 1,
      uploadedAt: r.createdAt || r.uploadedAt || null,
    })),
  };
}
