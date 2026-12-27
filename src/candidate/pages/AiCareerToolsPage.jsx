import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Briefcase,
  CheckCircle2,
  FileSearch,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';
import AtsResumeAnalyzer from '../components/AtsResumeAnalyzer';

export default function AiCareerToolsPage() {
  const { apiFetch, candidate } = useCandidateAuth();
  const [recommendedJobs, setRecommendedJobs] = useState([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await apiFetch('/api/candidate/jobs');
        if (!active) return;
        const allJobs = Array.isArray(data.jobs) ? data.jobs : [];
        const mySkills = new Set((candidate?.skills || []).map((s) => s.toLowerCase()));
        const ranked = allJobs
          .map((job) => {
            const jobSkills = Array.isArray(job.skills) ? job.skills : [];
            const matched = jobSkills.filter((s) => mySkills.has(s.toLowerCase()));
            return { ...job, matchCount: matched.length, matchedSkills: matched };
          })
          .sort((a, b) => b.matchCount - a.matchCount)
          .slice(0, 4);
        setRecommendedJobs(ranked);
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [candidate]);

  return (
    <div className="cp-page">
      <div className="cp-page-header">
        <span className="cp-eyebrow">Local NLP & Demo Mode</span>
        <h1 className="cp-page-title">AI Career Tools</h1>
        <p className="cp-page-sub">
          Analyze job descriptions against your resume, discover skill gaps, and explore role-matched opportunities.
          Results are computed locally using our built-in NLP engine.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20, marginBottom: 24 }}>
        {/* ATS & JD Analyzer */}
        <AtsResumeAnalyzer apiFetch={apiFetch} candidate={candidate} />

        {/* AI Job Recommendations */}
        <div className="cp-card" style={{ padding: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Target size={20} style={{ color: 'var(--cp-primary)' }} />
            <h2 style={{ margin: 0, fontSize: 18 }}>Skill-Matched Job Recommendations</h2>
          </div>
          <p style={{ fontSize: 13, color: 'var(--cp-muted)', marginTop: 0 }}>
            Ranked from live open roles based on your profile skills ({(candidate?.skills || []).length} skills listed).
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {recommendedJobs.map((job) => (
              <div key={job.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{job.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--cp-muted)' }}>
                    {job.company} • {job.location || 'Remote'}
                  </div>
                </div>
                <Link to={`/candidate/jobs/${job.id}`} className="cp-btn cp-btn-ghost">
                  <Briefcase size={14} /> View
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Career & Interview Prep Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div className="cp-card" style={{ padding: 20 }}>
          <Bot size={20} style={{ color: 'var(--cp-primary)', marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Resume Builder & Templates</h3>
          <p style={{ fontSize: 13, color: 'var(--cp-muted)', margin: '0 0 12px' }}>
            Build, reorder, and export ATS-friendly resumes as PDF.
          </p>
          <Link to="/candidate/resume" className="cp-btn cp-btn-ghost">Open Resume Tools</Link>
        </div>
        <div className="cp-card" style={{ padding: 20 }}>
          <TrendingUp size={20} style={{ color: 'var(--cp-primary)', marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Career Development & Quizzes</h3>
          <p style={{ fontSize: 13, color: 'var(--cp-muted)', margin: '0 0 12px' }}>
            Practice daily skill quizzes and track your learning plan.
          </p>
          <Link to="/candidate/career-development" className="cp-btn cp-btn-ghost">Open Career Hub</Link>
        </div>
        <div className="cp-card" style={{ padding: 20 }}>
          <CheckCircle2 size={20} style={{ color: 'var(--cp-primary)', marginBottom: 8 }} />
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Profile Completeness</h3>
          <p style={{ fontSize: 13, color: 'var(--cp-muted)', margin: '0 0 12px' }}>
            Keep your experience, education, and skills up to date for better matches.
          </p>
          <Link to="/candidate/profile" className="cp-btn cp-btn-ghost">Update Profile</Link>
        </div>
      </div>
    </div>
  );
}
