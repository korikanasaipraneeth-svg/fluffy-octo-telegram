import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  MapPin,
  Search,
  Trash2,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';

export default function SavedJobsPage() {
  const { apiFetch } = useCandidateAuth();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [savedIds, setSavedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [workModeFilter, setWorkModeFilter] = useState('all');
  const [toast, setToast] = useState('');
  const [removingIds, setRemovingIds] = useState(() => new Set());

  const loadSavedJobs = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/api/candidate/jobs');
      const loadedJobs = Array.isArray(data.jobs) ? data.jobs : [];
      setJobs(loadedJobs);
      setSavedIds(
        Array.isArray(data.savedJobIds)
          ? data.savedJobIds
          : loadedJobs.filter((j) => j.isSaved).map((j) => j.id)
      );
    } catch (err) {
      setError(err.message || 'Failed to load saved jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSavedJobs();
  }, []);

  const handleToggleSave = async (jobId) => {
    if (removingIds.has(jobId)) return;
    setRemovingIds((prev) => new Set(prev).add(jobId));
    try {
      const data = await apiFetch(`/api/candidate/saved-jobs/${jobId}`, { method: 'POST' });
      if (Array.isArray(data.savedJobIds)) {
        setSavedIds(data.savedJobIds);
      } else {
        setSavedIds((prev) => prev.filter((id) => id !== jobId));
      }
      setToast('Job removed from saved jobs.');
      setTimeout(() => setToast(''), 3000);
    } catch (err) {
      setError(err.message || 'Could not update saved job');
    } finally {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(jobId);
        return next;
      });
    }
  };

  const savedJobs = useMemo(() => {
    const idSet = new Set(savedIds);
    return jobs
      .filter((job) => idSet.has(job.id))
      .filter((job) => {
        if (workModeFilter !== 'all' && (job.workMode || '').toLowerCase() !== workModeFilter) {
          return false;
        }
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          (job.title || '').toLowerCase().includes(q) ||
          (job.company || '').toLowerCase().includes(q) ||
          (job.location || '').toLowerCase().includes(q) ||
          (Array.isArray(job.skills) && job.skills.some((s) => s.toLowerCase().includes(q)))
        );
      });
  }, [jobs, savedIds, query, workModeFilter]);

  return (
    <div className="cp-page">
      <div className="cp-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <span className="cp-eyebrow">Saved Opportunities</span>
          <h1 className="cp-page-title">Saved Jobs ({savedJobs.length})</h1>
          <p className="cp-page-sub">
            Review roles you bookmarked, filter by work mode, and apply directly before they close.
          </p>
        </div>
        <Link to="/candidate/jobs" className="cp-btn cp-btn-primary">
          <Briefcase size={16} /> Browse More Jobs
        </Link>
      </div>

      <div className="cp-card" style={{ marginBottom: 20, padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: '1 1 260px', position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--cp-muted)' }} />
          <input
            type="text"
            className="cp-input"
            style={{ paddingLeft: 36, width: '100%' }}
            placeholder="Search saved jobs by title, company, skill, or location..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="cp-input"
          style={{ width: 'auto', minWidth: 160 }}
          value={workModeFilter}
          onChange={(e) => setWorkModeFilter(e.target.value)}
        >
          <option value="all">All Work Modes</option>
          <option value="remote">Remote</option>
          <option value="hybrid">Hybrid</option>
          <option value="onsite">On-site</option>
        </select>
      </div>

      {error && (
        <div className="cp-alert cp-alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="cp-card" style={{ padding: 32, textAlign: 'center', color: 'var(--cp-muted)' }}>
          Loading saved jobs...
        </div>
      ) : savedJobs.length === 0 ? (
        <div className="cp-card" style={{ padding: 48, textAlign: 'center' }}>
          <Bookmark size={36} style={{ color: 'var(--cp-muted)', marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>No saved jobs found</h3>
          <p style={{ color: 'var(--cp-muted)', margin: '0 0 20px' }}>
            {savedIds.length === 0
              ? 'Bookmark jobs while browsing to keep track of roles you want to apply for.'
              : 'No saved jobs match your current search or filter.'}
          </p>
          <Link to="/candidate/jobs" className="cp-btn cp-btn-primary">
            Explore Open Roles
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
          {savedJobs.map((job) => {
            const isExpired = job.status === 'closed' || job.hasExpired;
            return (
              <div key={job.id} className="cp-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div>
                      <h3 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 700 }}>
                        <Link to={`/candidate/jobs/${job.id}`} style={{ color: 'var(--cp-text)', textDecoration: 'none' }}>
                          {job.title}
                        </Link>
                      </h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--cp-muted)', fontSize: 13 }}>
                        <Building2 size={14} />
                        <span>{job.company}</span>
                      </div>
                    </div>
                    {isExpired ? (
                      <span className="cp-badge cp-badge-danger">Closed</span>
                    ) : (
                      <span className="cp-badge cp-badge-success">Active</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12, fontSize: 13, color: 'var(--cp-muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={14} /> {job.location || 'Remote'}
                    </span>
                    {job.salary && <span>{job.salary}</span>}
                    {job.workMode && <span>{job.workMode}</span>}
                    {job.postedAt && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={14} /> {new Date(job.postedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  {Array.isArray(job.skills) && job.skills.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                      {job.skills.slice(0, 4).map((skill) => (
                        <span key={skill} className="cp-chip">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 12, borderTop: '1px solid var(--cp-border)' }}>
                  <button
                    type="button"
                    className="cp-btn cp-btn-ghost"
                    onClick={() => handleToggleSave(job.id)}
                    title="Remove from saved jobs"
                  >
                    <Trash2 size={15} /> Remove
                  </button>
                  <button
                    type="button"
                    className="cp-btn cp-btn-primary"
                    disabled={isExpired}
                    onClick={() => navigate(`/candidate/jobs/${job.id}`)}
                  >
                    <BookmarkCheck size={15} /> {isExpired ? 'Closed' : 'View & Apply'} <ExternalLink size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
