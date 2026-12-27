import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  Brain,
  Building2,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  MapPin,
  Play,
  Puzzle,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';
import { LocationDropdown, ExperienceDropdown } from '../../components/ui/SearchDropdowns';
import { getCompanyLogo } from '../../utils/companyLogos';

export default function DashboardHome() {
  const { candidate, apiFetch } = useCandidateAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('All');
  const [quizzes, setQuizzes] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLocation, setSearchLocation] = useState('');
  const [searchExp, setSearchExp] = useState('');
  const [savedIds, setSavedIds] = useState({});
  const [appliedIds, setAppliedIds] = useState({});
  const [applyingId, setApplyingId] = useState('');
  const [toast, setToast] = useState('');
  const [featuredCompanies, setFeaturedCompanies] = useState([]);
  const [pauseCompaniesScroll, setPauseCompaniesScroll] = useState(false);
  const quizStripRef = useRef(null);
  const rolesStripRef = useRef(null);
  const companiesStripRef = useRef(null);

  useEffect(() => {
    if (pauseCompaniesScroll) return undefined;
    const el = companiesStripRef.current;
    if (!el) return undefined;
    const timer = setInterval(() => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      if (el.scrollLeft >= maxScroll - 8) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: 200, behavior: 'smooth' });
      }
    }, 2400);
    return () => clearInterval(timer);
  }, [pauseCompaniesScroll, featuredCompanies.length, loading]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch('/api/candidate/dashboard'),
      apiFetch('/api/candidate/quizzes').catch(() => ({ quizzes: [] })),
      apiFetch('/api/candidate/companies').catch(() => ({ companies: [] })),
    ])
      .then(([dashData, quizData, compData]) => {
        if (active) {
          setSummary(dashData);
          setQuizzes(quizData.quizzes || []);
          setFeaturedCompanies(compData.companies || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3200);
  };

  const handleDashboardSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (searchLocation.trim()) params.set('loc', searchLocation.trim());
    if (searchExp) params.set('exp', searchExp);
    const qs = params.toString();
    navigate(qs ? `/candidate/jobs?${qs}` : '/candidate/jobs');
  };

  const handleQuickSave = async (jobId) => {
    try {
      await apiFetch(`/api/candidate/saved-jobs/${jobId}`, { method: 'POST' });
      setSavedIds((prev) => ({ ...prev, [jobId]: !prev[jobId] }));
      showToast('Updated saved jobs.');
    } catch (err) {
      showToast(err?.message || 'Could not update saved job.');
    }
  };

  const handleQuickApply = async (job) => {
    setApplyingId(job.id);
    try {
      await apiFetch('/api/candidate/applications', {
        method: 'POST',
        body: JSON.stringify({
          jobId: job.id,
          coverLetter: `Quick application submitted from JobNest Dashboard (${candidate?.fullName || 'Candidate'}).`,
        }),
      });
      setAppliedIds((prev) => ({ ...prev, [job.id]: true }));
      showToast(`Applied to ${job.title} at ${job.company}!`);
    } catch (err) {
      showToast(err?.message || 'Could not apply right now.');
    } finally {
      setApplyingId('');
    }
  };

  if (loading) {
    return <div className="cp-card">Loading your dashboard...</div>;
  }

  const completion = summary?.profileCompletion ?? 0;
  const firstName = (candidate?.fullName || 'there').split(' ')[0];

  const profileNudges = [
    !candidate?.photoUrl && !candidate?.avatarUrl
      ? { label: 'Add Photo', bonus: '+5%', to: '/candidate/profile' }
      : null,
    !candidate?.skills?.length
      ? { label: 'Add Skills', bonus: '+10%', to: '/candidate/profile' }
      : null,
    !candidate?.preferredRoles && !candidate?.preferredLocations
      ? { label: 'Add Preferences', bonus: '+5%', to: '/candidate/profile' }
      : null,
    !candidate?.headline && !candidate?.currentDesignation
      ? { label: 'Add Headline', bonus: '+5%', to: '/candidate/profile' }
      : null,
  ]
    .filter(Boolean)
    .slice(0, 2);

  const recommended = (summary?.recommendedJobs || []).filter(
    (j) => roleFilter === 'All' || j.workMode === roleFilter
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            right: 24,
            zIndex: 90,
            background: '#172033',
            color: '#FFFFFF',
            padding: '10px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: 'var(--cp-shadow-md)',
          }}
        >
          {toast}
        </div>
      )}

      {/* 1. CLEAN GREETING + INLINE JOB SEARCH BAR */}
      <div style={{ textAlign: 'center', padding: '12px 4px 4px' }}>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: 'var(--cp-text)', marginBottom: 14 }}>
          Welcome back, {firstName}
        </h1>
        <form
          onSubmit={handleDashboardSearch}
          style={{
            position: 'relative',
            zIndex: 20,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            maxWidth: 880,
            margin: '0 auto',
            padding: '7px 8px 7px 16px',
            background: '#FFFFFF',
            border: '1px solid var(--cp-border)',
            borderRadius: 9999,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1.6 1 200px', minWidth: 0 }}>
            <Search size={16} color="var(--cp-text-muted)" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by skills, company or job title"
              aria-label="Search jobs by skills, company or job title"
              style={{ border: 'none', outline: 'none', width: '100%', fontSize: 13.5, background: 'transparent', color: 'var(--cp-text)' }}
            />
          </div>
          <div style={{ width: 1, height: 22, background: 'var(--cp-border)' }} />
          <LocationDropdown
            value={searchLocation}
            onChange={setSearchLocation}
            placeholder="Location"
          />
          <div style={{ width: 1, height: 22, background: 'var(--cp-border)' }} />
          <ExperienceDropdown
            value={searchExp}
            onChange={setSearchExp}
            placeholder="Experience"
          />
          <button
            type="submit"
            className="cp-btn cp-btn-primary"
            style={{ borderRadius: 9999, padding: '10px 22px', whiteSpace: 'nowrap' }}
          >
            Search
          </button>
        </form>
      </div>

      {/* 2. SINGLE CONSOLIDATED PROFILE STATUS & ANALYTICS STRIP */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <div
          className="cp-card"
          style={{
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                padding: '7px 13px',
                borderRadius: 12,
                background: 'var(--cp-mint)',
                color: 'var(--cp-secondary)',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              {completion}%
            </span>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--cp-text)' }}>
                {completion >= 100 ? 'Profile complete' : 'Boost your profile visibility'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--cp-text-muted)' }}>
                {completion >= 100 ? 'Recruiters can see your full profile.' : 'Finish quick steps to rank higher.'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {profileNudges.map((nudge) => (
              <button
                key={nudge.label}
                type="button"
                className="cp-btn cp-btn-secondary cp-btn-sm"
                onClick={() => navigate(nudge.to)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 10 }}
              >
                <span style={{ color: 'var(--cp-secondary)', fontWeight: 700, fontSize: 11 }}>{nudge.bonus}</span>
                <span>{nudge.label}</span>
                <ArrowRight size={12} />
              </button>
            ))}
            {completion < 100 && profileNudges.length === 0 && (
              <button type="button" className="cp-btn cp-btn-secondary cp-btn-sm" onClick={() => navigate('/candidate/profile')}>
                Edit Profile <ArrowRight size={12} />
              </button>
            )}
          </div>
        </div>

        <div
          className="cp-card"
          style={{
            padding: '14px 18px',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: 10,
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--cp-text)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Eye size={14} color="var(--cp-primary)" /> {summary?.profileViews ?? 0}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--cp-text-muted)' }}>Views</div>
          </div>
          <button type="button" onClick={() => navigate('/candidate/applications')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--cp-primary)' }}>{summary?.totalApplications ?? 0}</div>
            <div style={{ fontSize: 11.5, color: 'var(--cp-text-muted)' }}>Applied</div>
          </button>
          <button type="button" onClick={() => navigate('/candidate/jobs')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--cp-text)' }}>{summary?.savedJobsCount ?? 0}</div>
            <div style={{ fontSize: 11.5, color: 'var(--cp-text-muted)' }}>Saved</div>
          </button>
          <button type="button" onClick={() => navigate('/candidate/interviews')} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--cp-secondary)' }}>{summary?.upcomingInterviewsCount ?? 0}</div>
            <div style={{ fontSize: 11.5, color: 'var(--cp-text-muted)' }}>Interviews</div>
          </button>
        </div>
      </div>

      {/* 3. RECOMMENDED JOBS */}
      <section className="cp-card cp-rec-section">
        <div className="cp-rec-header">
          <div className="cp-rec-title-group">
            <span className="cp-rec-eyebrow">
              <Sparkles size={13} /> RECOMMENDED FOR YOU
            </span>
            <h2 className="cp-rec-heading">Jobs matching your profile</h2>
            <p className="cp-rec-subtitle">
              Discover opportunities selected based on your skills, experience, and career interests.
            </p>
          </div>
          <div className="cp-rec-controls">
            <div className="cp-rec-filters" role="tablist" aria-label="Filter recommended jobs by work mode">
              {['All', 'Hybrid', 'Remote', 'On-site'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === tab}
                  onClick={() => setRoleFilter(tab)}
                  className={`cp-btn cp-btn-sm cp-rec-filter-btn ${roleFilter === tab ? 'cp-btn-primary' : 'cp-btn-secondary'}`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('/candidate/jobs')}
              className="cp-rec-view-all"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>
        </div>

        <div className="cp-rec-subbar">
          <span className="cp-rec-count">
            {recommended.length === 0
              ? '0 recommended jobs'
              : `Showing ${Math.min(3, recommended.length)} of ${recommended.length} recommended ${recommended.length === 1 ? 'job' : 'jobs'}`}
          </span>
          <div className="cp-rec-nav-arrows">
            <button
              type="button"
              aria-label="Scroll jobs left"
              className="cp-rec-arrow-btn"
              onClick={() => rolesStripRef.current?.scrollBy({ left: -360, behavior: 'smooth' })}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Scroll jobs right"
              className="cp-rec-arrow-btn"
              onClick={() => rolesStripRef.current?.scrollBy({ left: 360, behavior: 'smooth' })}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div ref={rolesStripRef} className="cp-rec-carousel">
          {recommended.length === 0 ? (
            <p className="cp-rec-empty">
              No jobs found for this work mode right now.
            </p>
          ) : (
            recommended.map((job) => {
              const logoInfo = getCompanyLogo(job.company);
              const logoSrc = job.companyLogo || logoInfo?.logo || null;
              const initials = String(job.company || 'CO')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || '')
                .join('');
              const workMode = job.workMode || 'On-site';
              const WorkModeIcon = workMode === 'Remote' ? Globe : workMode === 'Hybrid' ? Building2 : MapPin;
              const postedLabel = job.postedAgo || (job.postedAt ? new Date(job.postedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Recently');

              return (
                <article key={job.id} className="cp-rec-card">
                  {/* Top Company Branded Banner */}
                  <div
                    className="cp-rec-banner"
                    onClick={() => navigate(`/candidate/jobs/${job.id}`)}
                  >
                    {logoSrc ? (
                      <div className="cp-rec-banner-logo-wrap">
                        <img
                          src={logoSrc}
                          alt={`${job.company} logo`}
                          className="cp-rec-banner-logo"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const fallback = e.currentTarget.nextElementSibling;
                            if (fallback) fallback.style.display = 'flex';
                          }}
                        />
                        <div className="cp-rec-banner-fallback" style={{ display: 'none' }}>
                          <span className="cp-rec-banner-initials">{initials}</span>
                          <span className="cp-rec-banner-name">{job.company}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="cp-rec-banner-fallback">
                        <span className="cp-rec-banner-initials">{initials}</span>
                        <span className="cp-rec-banner-name">{job.company}</span>
                      </div>
                    )}
                  </div>

                  {/* Company Info & Work Mode Badge */}
                  <div className="cp-rec-company-row">
                    <div className="cp-rec-company-left">
                      <div className="cp-rec-avatar" aria-hidden="true">
                        {initials}
                      </div>
                      <div className="cp-rec-company-meta">
                        <div className="cp-rec-company-name">{job.company}</div>
                        <div className="cp-rec-company-loc">{job.location}</div>
                      </div>
                    </div>
                    <span className="cp-rec-mode-badge">
                      <WorkModeIcon size={12} />
                      {workMode}
                    </span>
                  </div>

                  {/* Job Information */}
                  <div className="cp-rec-body">
                    <h3
                      onClick={() => navigate(`/candidate/jobs/${job.id}`)}
                      className="cp-rec-job-title"
                    >
                      {job.title}
                    </h3>

                    <div className="cp-rec-meta-line">
                      <span className="cp-rec-salary">{job.salary || 'Competitive'}</span>
                      <span className="cp-rec-meta-dot">•</span>
                      <span>{job.experience || '2–5 yrs'}</span>
                      <span className="cp-rec-meta-dot">•</span>
                      <span>{job.employmentType || 'Full-time'}</span>
                      <span className="cp-rec-meta-dot">•</span>
                      <span>{postedLabel}</span>
                    </div>

                    <div className="cp-rec-skills">
                      {(job.skills || []).slice(0, 4).map((skill) => (
                        <span key={skill} className="cp-rec-skill-tag">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Bottom Action Section */}
                  <div className="cp-rec-actions">
                    <button
                      type="button"
                      className={`cp-btn cp-btn-sm cp-rec-save-btn ${savedIds[job.id] ? 'is-saved' : 'cp-btn-secondary'}`}
                      onClick={() => handleQuickSave(job.id)}
                    >
                      <Bookmark size={14} fill={savedIds[job.id] ? 'var(--cp-primary)' : 'none'} />
                      {savedIds[job.id] ? 'Saved' : 'Save'}
                    </button>
                    {appliedIds[job.id] ? (
                      <span className="cp-rec-applied-pill">
                        Applied ✓
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="cp-btn cp-btn-primary cp-btn-sm cp-rec-apply-btn"
                        disabled={applyingId === job.id}
                        onClick={() => handleQuickApply(job)}
                      >
                        <Zap size={14} /> {applyingId === job.id ? 'Applying...' : 'Quick Apply'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* 4. RECENT APPLICATIONS + ATS RESUME SCANNER */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div className="cp-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700 }}>Recent Applications</h2>
            <button type="button" className="cp-btn cp-btn-secondary cp-btn-sm" onClick={() => navigate('/candidate/applications')}>
              View All <ArrowRight size={13} />
            </button>
          </div>
          {(summary?.recentApplications || []).length === 0 ? (
            <p style={{ fontSize: 13.5, color: 'var(--cp-text-muted)' }}>
              You haven&apos;t applied to any jobs yet. Use Quick Apply above to get started.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {summary.recentApplications.map((app) => (
                <div key={app.id} style={{ padding: 12, border: '1px solid var(--cp-border)', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{app.jobTitle}</div>
                    <div style={{ fontSize: 12, color: 'var(--cp-text-muted)' }}>{app.company}</div>
                  </div>
                  <span className="cp-badge cp-badge-primary">{app.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="cp-card" style={{ background: 'linear-gradient(135deg, #F4EAFE 0%, #E6F7F3 100%)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>ATS Resume Scanner</h2>
            <p style={{ fontSize: 13.5, color: 'var(--cp-text-muted)' }}>
              Check your resume keyword match score against any job description before applying.
            </p>
          </div>
          <button type="button" className="cp-btn cp-btn-primary cp-btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => navigate('/candidate/resume')}>
            Open Resume Tools <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* 5. FEATURED COMPANIES */}
      {(() => {
        const BRAND_COLORS = {
          infosys: { bg: '#007CC3', color: '#FFFFFF', label: 'IN' },
          tcs: { bg: '#6900C7', color: '#FFFFFF', label: 'TCS' },
          wipro: { bg: '#341C53', color: '#FFFFFF', label: 'W' },
          accenture: { bg: '#A100FF', color: '#FFFFFF', label: '>' },
          cognizant: { bg: '#0033A0', color: '#FFFFFF', label: 'C' },
          flipkart: { bg: '#2874F0', color: '#FFE500', label: 'Fk' },
          swiggy: { bg: '#FC8019', color: '#FFFFFF', label: 'S' },
          phonepe: { bg: '#5F259F', color: '#FFFFFF', label: 'Pe' },
          zoho: { bg: '#E42527', color: '#FFFFFF', label: 'Z' },
          uber: { bg: '#111827', color: '#FFFFFF', label: 'U' },
          bigbasket: { bg: '#84C225', color: '#FFFFFF', label: 'bb' },
        };
        const getBrandStyle = (name = '') => {
          const lower = name.toLowerCase();
          const key = Object.keys(BRAND_COLORS).find((k) => lower.includes(k));
          if (key) return BRAND_COLORS[key];
          const initials = name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0].toUpperCase())
            .join('') || 'JN';
          return { bg: 'linear-gradient(135deg, #6D28D9, #4F46E5)', color: '#FFFFFF', label: initials };
        };
        const baseCompanies =
          featuredCompanies.length > 0
            ? featuredCompanies.map((c) => ({ id: c.id, name: c.name, logoUrl: c.logoUrl || c.logo || '' }))
            : [
                { id: 'infosys', name: 'Infosys' },
                { id: 'tcs', name: 'TCS Digital' },
                { id: 'wipro', name: 'Wipro' },
                { id: 'accenture', name: 'Accenture' },
                { id: 'cognizant', name: 'Cognizant' },
                { id: 'flipkart', name: 'Flipkart' },
                { id: 'swiggy', name: 'Swiggy' },
                { id: 'phonepe', name: 'PhonePe' },
                { id: 'zoho', name: 'Zoho' },
                { id: 'uber', name: 'Uber' },
              ];
        const displayCompanies = [...baseCompanies, ...baseCompanies.map((c, i) => ({ ...c, id: `${c.id}-dup-${i}` }))];
        return (
          <div className="cp-card" style={{ padding: '20px 22px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--cp-text)' }}>
                Featured Companies
              </h2>
              <button
                type="button"
                onClick={() => navigate('/candidate/companies')}
                style={{ background: 'none', border: 'none', color: 'var(--cp-primary)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
              >
                View all →
              </button>
            </div>
            <div
              style={{ position: 'relative' }}
              onMouseEnter={() => setPauseCompaniesScroll(true)}
              onMouseLeave={() => setPauseCompaniesScroll(false)}
            >
              <button
                type="button"
                aria-label="Scroll companies left"
                onClick={() => companiesStripRef.current?.scrollBy({ left: -260, behavior: 'smooth' })}
                style={{ position: 'absolute', left: -12, top: '50%', transform: 'translateY(-50%)', zIndex: 5, width: 30, height: 30, borderRadius: '50%', background: '#FFFFFF', color: 'var(--cp-text)', border: '1px solid var(--cp-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 8px rgba(15,23,42,0.08)' }}
              >
                <ChevronLeft size={15} />
              </button>
              <div
                ref={companiesStripRef}
                style={{ display: 'flex', gap: 12, overflowX: 'auto', padding: '4px 6px', scrollBehavior: 'smooth', scrollbarWidth: 'none' }}
              >
                {displayCompanies.map((comp) => {
                  const brand = getBrandStyle(comp.name);
                  const brandLogo = getCompanyLogo(comp.name);
                  const resolvedLogo = brandLogo?.logo || comp.logoUrl || '';
                  return (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => navigate(`/candidate/jobs?q=${encodeURIComponent(comp.name)}`)}
                      title={comp.name}
                      style={{
                        flex: '0 0 auto',
                        minWidth: 152,
                        height: 54,
                        padding: '10px 18px',
                        borderRadius: 12,
                        background: '#FFFFFF',
                        border: '1px solid var(--cp-border)',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 10,
                        fontSize: 14,
                        fontWeight: 700,
                        color: 'var(--cp-text)',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {resolvedLogo ? (
                        <>
                          <img
                            src={resolvedLogo}
                            alt={comp.name}
                            style={{
                              height: brandLogo?.height || 24,
                              width: 'auto',
                              maxWidth: 42,
                              objectFit: 'contain',
                              borderRadius: brandLogo?.rounded ? 6 : 0,
                              flexShrink: 0,
                              display: 'block',
                            }}
                          />
                          <span>{comp.name}</span>
                        </>
                      ) : (
                        <>
                          <span
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 8,
                              background: brand.bg,
                              color: brand.color,
                              fontSize: brand.label.length > 2 ? 10 : 12,
                              fontWeight: 800,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {brand.label}
                          </span>
                          <span>{comp.name}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                aria-label="Scroll companies right"
                onClick={() => companiesStripRef.current?.scrollBy({ left: 260, behavior: 'smooth' })}
                style={{ position: 'absolute', right: -12, top: '50%', transform: 'translateY(-50%)', zIndex: 5, width: 30, height: 30, borderRadius: '50%', background: '#FFFFFF', color: 'var(--cp-text)', border: '1px solid var(--cp-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 8px rgba(15,23,42,0.08)' }}
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 6. DAILY QUIZ CHALLENGE */}
      {quizzes.length > 0 && (
        <div
          className="cp-card jn-grid-dashboard-quiz"
          style={{ background: 'linear-gradient(135deg, #F4EAFE 0%, #FFFFFF 45%, #F4EAFE 100%)', padding: 20, gap: 20 }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--cp-primary)', letterSpacing: '0.04em', marginBottom: 6 }}>
              DAILY QUIZ CHALLENGE
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--cp-text)', marginBottom: 6 }}>
              Practice essential skills in minutes
            </h2>
            <button type="button" className="cp-btn cp-btn-secondary cp-btn-sm" onClick={() => navigate('/candidate/interviews')}>
              Explore quizzes
            </button>
          </div>

          <div style={{ position: 'relative', minWidth: 0 }}>
            <button
              type="button"
              aria-label="Scroll quizzes left"
              onClick={() => quizStripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })}
              style={{ position: 'absolute', left: -12, top: '50%', transform: 'translateY(-50%)', zIndex: 5, width: 32, height: 32, borderRadius: '50%', background: '#171B3A', color: '#FFFFFF', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 12px rgba(23,27,58,0.2)' }}
            >
              <ChevronLeft size={16} />
            </button>
            <div ref={quizStripRef} style={{ display: 'flex', alignItems: 'stretch', gap: 14, overflowX: 'auto', padding: '4px 2px 6px', scrollBehavior: 'smooth', scrollbarWidth: 'none' }}>
              {quizzes.map((q) => {
                const getTagStyle = (tag = '') => {
                  const t = tag.toLowerCase();
                  if (t.includes('quant')) return { bg: '#EFF6FF', border: '#DBEAFE', color: '#1E3A8A', icon: <Calculator size={12} strokeWidth={2.2} style={{ color: '#2563EB', flexShrink: 0 }} /> };
                  if (t.includes('lrdi') || t.includes('logic') || t.includes('reason')) return { bg: '#F5F3FF', border: '#EDE9FE', color: '#3B0764', icon: <Puzzle size={12} strokeWidth={2.2} style={{ color: '#7C3AED', flexShrink: 0 }} /> };
                  if (t.includes('varc') || t.includes('verbal') || t.includes('english')) return { bg: '#EEF2FF', border: '#E0E7FF', color: '#1E1B4B', icon: <BookOpen size={12} strokeWidth={2.2} style={{ color: '#4F46E5', flexShrink: 0 }} /> };
                  return { bg: '#F1F5F9', border: '#E2E8F0', color: '#1E293B', icon: <Sparkles size={12} strokeWidth={2.2} style={{ color: '#4F46E5', flexShrink: 0 }} /> };
                };
                return (
                  <div
                    key={q.id}
                    style={{
                      minWidth: 244,
                      flex: '0 0 244px',
                      background: 'linear-gradient(160deg, #FFFFFF 0%, #F5F7FF 100%)',
                      border: '1px solid rgba(99, 102, 241, 0.16)',
                      borderRadius: 22,
                      padding: 18,
                      boxShadow: '0 4px 18px rgba(30, 41, 59, 0.05)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 16,
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 11,
                            background: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)',
                            color: '#FFFFFF',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            boxShadow: '0 4px 10px rgba(79, 70, 229, 0.24)',
                          }}
                        >
                          <Brain size={19} strokeWidth={2.1} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: 16,
                              lineHeight: 1.25,
                              color: '#0F172A',
                              letterSpacing: '-0.015em',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {q.title}
                          </div>
                          <div style={{ fontSize: 12, color: '#64748B', fontWeight: 500, marginTop: 2 }}>
                            Practice and improve your skills
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(q.tags || []).slice(0, 3).map((t) => {
                          const style = getTagStyle(t);
                          return (
                            <span
                              key={t}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                height: 28,
                                padding: '0 10px',
                                borderRadius: 999,
                                background: style.bg,
                                border: `1px solid ${style.border}`,
                                color: style.color,
                                fontSize: 12,
                                fontWeight: 600,
                                transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.transform = 'translateY(-1px)';
                                e.currentTarget.style.boxShadow = '0 2px 6px rgba(37, 99, 235, 0.1)';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = 'none';
                              }}
                            >
                              {style.icon}
                              <span>{t}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/candidate/quiz/${encodeURIComponent(q.title)}`)}
                      style={{
                        width: '100%',
                        height: 38,
                        borderRadius: 12,
                        border: 'none',
                        background: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)',
                        color: '#FFFFFF',
                        fontSize: 13.5,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                        transition: 'transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px)';
                        e.currentTarget.style.boxShadow = '0 6px 16px rgba(79, 70, 229, 0.32)';
                        e.currentTarget.style.filter = 'brightness(1.04)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = 'translateY(0)';
                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(37, 99, 235, 0.25)';
                        e.currentTarget.style.filter = 'none';
                      }}
                      onMouseDown={(e) => {
                        e.currentTarget.style.transform = 'scale(0.98)';
                      }}
                      onMouseUp={(e) => {
                        e.currentTarget.style.transform = 'translateY(-1px)';
                      }}
                    >
                      <Play size={13} fill="currentColor" strokeWidth={2} />
                      <span>Start now</span>
                      <ArrowRight size={14} strokeWidth={2.2} />
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              aria-label="Scroll quizzes right"
              onClick={() => quizStripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
              style={{ position: 'absolute', right: -10, top: '50%', transform: 'translateY(-50%)', zIndex: 5, width: 32, height: 32, borderRadius: '50%', background: '#171B3A', color: '#FFFFFF', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 4px 12px rgba(23,27,58,0.2)' }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
