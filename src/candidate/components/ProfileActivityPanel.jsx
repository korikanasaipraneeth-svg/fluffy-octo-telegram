import { useCallback, useEffect, useState } from 'react';
import { Clock, Download, FileText, History, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';

export default function ProfileActivityPanel({ lastUpdatedAt, onProfileSynced }) {
  const { apiFetch } = useCandidateAuth();
  const [profileHistory, setProfileHistory] = useState([]);
  const [resumeVersions, setResumeVersions] = useState([]);
  const [automationHistory, setAutomationHistory] = useState([]);
  const [automationConfig, setAutomationConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [histRes, verRes, autoRes] = await Promise.all([
        apiFetch('/api/candidate/profile/history?limit=5'),
        apiFetch('/api/candidate/resume-engine/versions?limit=5'),
        apiFetch('/api/candidate/automation/status?limit=5'),
      ]);
      setProfileHistory(histRes.history || []);
      setResumeVersions(verRes.versions || []);
      setAutomationHistory(autoRes.history || []);
      setAutomationConfig(autoRes.config || null);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load activity.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const handleExportBundle = async () => {
    setStatusMsg('');
    setErrorMsg('');
    try {
      const data = await apiFetch('/api/candidate/automation/export-bundle', { method: 'POST' });
      const blob = new Blob([JSON.stringify(data.bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `profile-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Profile & resume bundle exported.');
      loadActivity();
    } catch (err) {
      setErrorMsg(err.message || 'Export failed.');
    }
  };

  const handleApplyVersionToProfile = async (version) => {
    if (!window.confirm(`Apply extracted data from "${version.originalFileName}" (v${version.versionNumber}) to your profile?`)) {
      return;
    }
    setStatusMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/candidate/resume-engine/versions/${version.id}/apply-to-profile`, {
        method: 'POST',
        body: JSON.stringify({ confirmed: true, reviewedData: version.parsedData }),
      });
      setStatusMsg(`Applied ${res.changedFields?.length || 0} field(s) to profile.`);
      loadActivity();
      if (onProfileSynced) onProfileSynced();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to apply resume data.');
    }
  };

  return (
    <section className="cp-card" style={{ padding: 20, marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={17} /> Profile Activity, Resume Versions &amp; Export
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--cp-text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Clock size={12} /> Last updated:{' '}
            {lastUpdatedAt ? new Date(lastUpdatedAt).toLocaleString() : 'Not recorded yet'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="cp-btn cp-btn-outline cp-btn-sm" onClick={loadActivity} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
          <button type="button" className="cp-btn cp-btn-primary cp-btn-sm" onClick={handleExportBundle}>
            <Download size={13} /> Export Profile Bundle
          </button>
        </div>
      </div>

      {statusMsg && (
        <div style={{ padding: '8px 12px', borderRadius: 8, background: '#ECFDF5', color: '#065F46', fontSize: 12.5, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={14} /> {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div style={{ padding: '8px 12px', borderRadius: 8, background: '#FEF2F2', color: '#991B1B', fontSize: 12.5, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
          <AlertTriangle size={14} /> {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <div style={{ border: '1px solid var(--cp-border, #E5E7EB)', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Recent Profile Updates</div>
          {profileHistory.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>No profile updates recorded yet.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {profileHistory.map((h) => (
                <li key={h.id} style={{ fontSize: 12, borderBottom: '1px solid #F3F4F6', paddingBottom: 6 }}>
                  <div style={{ fontWeight: 500 }}>{h.summary}</div>
                  <div style={{ color: 'var(--cp-text-muted)', fontSize: 11 }}>
                    {new Date(h.createdAt).toLocaleString()} · {h.source}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ border: '1px solid var(--cp-border, #E5E7EB)', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Resume Versions</div>
          {resumeVersions.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>No uploaded resume versions yet.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {resumeVersions.map((v) => (
                <li key={v.id} style={{ fontSize: 12, borderBottom: '1px solid #F3F4F6', paddingBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div>
                    <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <FileText size={12} /> v{v.versionNumber} · {v.originalFileName}
                    </div>
                    <div style={{ color: 'var(--cp-text-muted)', fontSize: 11 }}>
                      {v.status} · {Math.round((v.fileSizeBytes || 0) / 1024)} KB
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cp-btn cp-btn-outline cp-btn-sm"
                    onClick={() => handleApplyVersionToProfile(v)}
                  >
                    Apply
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ border: '1px solid var(--cp-border, #E5E7EB)', borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
            Automation &amp; Export ({automationConfig?.mode === 'browser_automation' ? 'Browser' : 'Self-Service'})
          </div>
          {automationHistory.length === 0 ? (
            <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>No export or automation runs yet.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {automationHistory.map((a) => (
                <li key={a.id} style={{ fontSize: 12, borderBottom: '1px solid #F3F4F6', paddingBottom: 6 }}>
                  <div style={{ fontWeight: 500 }}>{a.action} · {a.status}</div>
                  <div style={{ color: 'var(--cp-text-muted)', fontSize: 11 }}>
                    {new Date(a.createdAt).toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
