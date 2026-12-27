import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileText, Send } from 'lucide-react';

const COMPLAINT_CATEGORIES = [
  'Camera / Hardware Problem',
  'Technical Failure',
  'Incorrect Security Flag',
  'Unfair Examination Termination',
  'Suspicious System Behavior',
  'Connectivity Problem',
  'Incorrect Evaluation',
  'General Examination Grievance',
];

export default function ExamComplaintsPanel({ apiFetch, assessment, sessionId, onClose }) {
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0]);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [incidentRef, setIncidentRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [myComplaints, setMyComplaints] = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  const loadComplaints = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await apiFetch('/api/exams/complaints/my');
      setMyComplaints(data?.complaints || []);
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!subject.trim() || !description.trim()) {
      setError('Please provide both a subject and detailed description.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/exams/complaints', {
        method: 'POST',
        body: JSON.stringify({
          assessmentId: assessment?.id || null,
          sessionId: sessionId || null,
          category,
          subject: subject.trim(),
          description: description.trim(),
          incidentRef: incidentRef.trim() || null,
        }),
      });
      setSubmittedComplaint(data.complaint);
      setSubject('');
      setDescription('');
      setIncidentRef('');
      await loadComplaints();
    } catch (err) {
      setError(err?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="cp-card" style={{ padding: 20, marginTop: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Exam Grievance &amp; Complaint Portal</h3>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--cp-text-muted)' }}>
            Complaints are routed directly to the conducting organization ({assessment?.provider || 'Exam Provider'}).
          </p>
        </div>
        {onClose && (
          <button type="button" className="cp-btn cp-btn-secondary" onClick={onClose}>
            Close
          </button>
        )}
      </div>

      {submittedComplaint && (
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#065F46',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13,
          }}
        >
          <CheckCircle2 size={18} />
          <div>
            <strong>Complaint Submitted!</strong> Reference Number:{' '}
            <code>{submittedComplaint.referenceNumber}</code> — Routed to{' '}
            <strong>{submittedComplaint.companyName}</strong>.
          </div>
        </div>
      )}

      {error && (
        <div
          style={{
            padding: 10,
            borderRadius: 8,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            >
              {COMPLAINT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Incident Reference (Optional)
            </label>
            <input
              type="text"
              value={incidentRef}
              onChange={(e) => setIncidentRef(e.target.value)}
              placeholder="e.g. CAMERA_DISCONNECTED or Session ID"
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
            />
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Subject</label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief summary of the issue"
            required
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
            Detailed Description
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what happened, including approximate time and any error messages..."
            required
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 13 }}
          />
        </div>

        <div>
          <button type="submit" className="cp-btn cp-btn-primary" disabled={submitting} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Send size={14} />
            {submitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
        </div>
      </form>

      <div>
        <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
          <FileText size={15} /> My Submitted Complaints
        </h4>
        {loadingList ? (
          <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>Loading complaints...</div>
        ) : myComplaints.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>No complaints submitted yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {myComplaints.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12.5,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {c.referenceNumber} — {c.subject}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--cp-text-muted)', marginTop: 2 }}>
                    {c.category} • Routed to: {c.companyName} • {new Date(c.createdAt).toLocaleString()}
                  </div>
                </div>
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    background: c.status === 'Resolved' ? '#DCFCE7' : '#FEF3C7',
                    color: c.status === 'Resolved' ? '#166534' : '#92400E',
                  }}
                >
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
