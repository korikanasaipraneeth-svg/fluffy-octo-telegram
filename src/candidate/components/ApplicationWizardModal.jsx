import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  User,
  GraduationCap,
  Briefcase,
  FileText,
  HelpCircle,
  ClipboardCheck,
  AlertCircle,
  Plus,
  Trash2,
  Upload,
  Edit3,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';

const STEPS = [
  { id: 1, label: 'Personal', icon: User },
  { id: 2, label: 'Education', icon: GraduationCap },
  { id: 3, label: 'Professional', icon: Briefcase },
  { id: 4, label: 'Documents', icon: FileText },
  { id: 5, label: 'Questions', icon: HelpCircle },
  { id: 6, label: 'Review', icon: ClipboardCheck },
];

const DRAFT_STORAGE_PREFIX = 'jobnest_app_draft_';
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const isValidUrl = (val) => {
  if (!val || !val.trim()) return true;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

const isValidPhone = (val) => {
  const digits = String(val || '').replace(/[\s\-().+]/g, '');
  return /^\d{7,15}$/.test(digits);
};

export default function ApplicationWizardModal({
  job,
  candidate,
  resumes = [],
  apiFetch: apiFetchProp,
  onClose,
  onSuccess,
}) {
  const { apiFetch: contextApiFetch } = useCandidateAuth();
  const apiFetch = apiFetchProp || contextApiFetch;
  const [step, setStep] = useState(1);
  const [maxCompletedStep, setMaxCompletedStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState('');
  const [error, setError] = useState('');
  const [submittedRef, setSubmittedRef] = useState('');
  const [submittedAt, setSubmittedAt] = useState('');
  const [localResumes, setLocalResumes] = useState(resumes);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const draftTimerRef = useRef(null);

  const draftKey = `${DRAFT_STORAGE_PREFIX}${candidate?.id || 'anon'}_${job?.id || 'job'}`;

  // Step 1: Personal Info
  const [personalInfo, setPersonalInfo] = useState({
    fullName: candidate?.fullName || '',
    email: candidate?.email || '',
    phone: candidate?.phone || '',
    location: candidate?.location || '',
    linkedin: candidate?.linkedin || '',
    portfolio: candidate?.portfolio || candidate?.github || '',
  });

  // Step 2: Education (supports multiple records)
  const initialEdu =
    Array.isArray(candidate?.education) && candidate.education.length > 0
      ? candidate.education.map((e) => ({
          qualification: e.qualification || 'B.Tech / B.E.',
          degree: e.degree || '',
          specialization: e.specialization || '',
          institution: e.institution || e.college || '',
          graduationYear: String(e.graduationYear || e.year || ''),
          score: String(e.score || e.cgpa || ''),
        }))
      : [
          {
            qualification: 'B.Tech / B.E.',
            degree: '',
            specialization: '',
            institution: '',
            graduationYear: '',
            score: '',
          },
        ];
  const [educationList, setEducationList] = useState(initialEdu);

  // Step 3: Professional
  const [professionalInfo, setProfessionalInfo] = useState({
    employmentStatus: candidate?.experience?.length ? 'Experienced' : 'Fresher',
    totalExperience: candidate?.totalExperience || (candidate?.experience?.length ? '2+ years' : '0 years'),
    currentCompany: candidate?.currentCompany || '',
    currentDesignation: candidate?.currentDesignation || candidate?.headline || '',
    noticePeriod: candidate?.noticePeriod || 'Immediate',
    currentSalary: candidate?.currentSalary || '',
    expectedSalary: candidate?.expectedSalary || '',
    summary: candidate?.summary || '',
    skills: Array.isArray(candidate?.skills) ? candidate.skills.join(', ') : '',
  });
  const [skillInput, setSkillInput] = useState('');
  const [workHistory, setWorkHistory] = useState(
    Array.isArray(candidate?.experience) ? candidate.experience : []
  );

  // Step 4: Documents
  const [selectedResumeId, setSelectedResumeId] = useState(resumes[0]?.id || '');
  const [coverLetter, setCoverLetter] = useState('');
  const [documents, setDocuments] = useState({
    photo: null,
    coverLetterFile: null,
    educationCert: null,
    experienceCert: null,
    otherDoc: null,
  });

  // Step 5: Employer Questions
  const employerQuestions = Array.isArray(job?.questions) ? job.questions : [];
  const [answers, setAnswers] = useState({});

  // Step 6: Declaration
  const [declared, setDeclared] = useState(false);

  // Restore draft on mount (localStorage first, then backend)
  useEffect(() => {
    let active = true;
    try {
      const cached = localStorage.getItem(draftKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.personalInfo) setPersonalInfo(parsed.personalInfo);
        if (Array.isArray(parsed.education) && parsed.education.length > 0) setEducationList(parsed.education);
        if (parsed.professionalInfo) setProfessionalInfo(parsed.professionalInfo);
        if (Array.isArray(parsed.workHistory)) setWorkHistory(parsed.workHistory);
        if (parsed.resumeId) setSelectedResumeId(parsed.resumeId);
        if (parsed.coverLetter) setCoverLetter(parsed.coverLetter);
        if (parsed.documents) setDocuments(parsed.documents);
        if (parsed.answers) setAnswers(parsed.answers);
        if (parsed.step) setStep(parsed.step);
      }
    } catch {
      // ignore localStorage parse errors
    }

    if (apiFetch && job?.id) {
      apiFetch(`/api/candidate/application-drafts/${encodeURIComponent(job.id)}`)
        .then((res) => {
          if (!active || !res?.draft) return;
          const d = res.draft;
          if (d.personalInfo) setPersonalInfo((prev) => ({ ...prev, ...d.personalInfo }));
          if (Array.isArray(d.education) && d.education.length > 0) setEducationList(d.education);
          if (d.professionalInfo) setProfessionalInfo((prev) => ({ ...prev, ...d.professionalInfo }));
          if (d.resumeId) setSelectedResumeId(d.resumeId);
          if (d.coverLetter) setCoverLetter(d.coverLetter);
          if (d.documents) setDocuments((prev) => ({ ...prev, ...d.documents }));
          if (d.answers) setAnswers(d.answers);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [draftKey, apiFetch, job?.id]);

  // Auto-save draft on changes
  useEffect(() => {
    if (!dirty || submittedRef) return;
    const payload = {
      step,
      personalInfo,
      education: educationList,
      professionalInfo,
      workHistory,
      resumeId: selectedResumeId,
      coverLetter,
      documents,
      answers,
    };
    try {
      localStorage.setItem(draftKey, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }

    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      if (apiFetch && job?.id) {
        apiFetch(`/api/candidate/application-drafts/${encodeURIComponent(job.id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
    }, 800);

    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [
    dirty,
    submittedRef,
    step,
    personalInfo,
    educationList,
    professionalInfo,
    workHistory,
    selectedResumeId,
    coverLetter,
    documents,
    answers,
    draftKey,
    apiFetch,
    job?.id,
  ]);

  const markDirty = () => {
    if (!dirty) setDirty(true);
  };

  const handleSafeClose = () => {
    if (submittedRef || !dirty) {
      onClose();
      return;
    }
    setConfirmDiscard(true);
  };

  const skillTags = professionalInfo.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const addSkillTag = () => {
    const val = skillInput.trim();
    if (!val) return;
    if (!skillTags.some((t) => t.toLowerCase() === val.toLowerCase())) {
      const next = [...skillTags, val].join(', ');
      setProfessionalInfo({ ...professionalInfo, skills: next });
      markDirty();
    }
    setSkillInput('');
  };

  const removeSkillTag = (tag) => {
    const next = skillTags.filter((t) => t !== tag).join(', ');
    setProfessionalInfo({ ...professionalInfo, skills: next });
    markDirty();
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExt = /\.(pdf|doc|docx)$/i;
    if (!allowedExt.test(file.name)) {
      setError('Resume must be a PDF, DOC, or DOCX file.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('Resume file size must be 5 MB or less.');
      return;
    }
    setError('');
    setUploadingDoc('resume');
    try {
      const res = await apiFetch('/api/candidate/resumes', {
        method: 'POST',
        body: JSON.stringify({
          title: file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          sizeBytes: file.size,
        }),
      });
      if (res?.resume) {
        setLocalResumes((prev) => [res.resume, ...prev]);
        setSelectedResumeId(res.resume.id);
        markDirty();
      }
    } catch (err) {
      setError(err.message || 'Failed to upload resume.');
    } finally {
      setUploadingDoc('');
      e.target.value = '';
    }
  };

  const handleOptionalDocUpload = (docKey, allowedRegex, label) => (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!allowedRegex.test(file.name)) {
      setError(`${label} has an unsupported file format.`);
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError(`${label} must be 5 MB or less.`);
      return;
    }
    setError('');
    setDocuments((prev) => ({
      ...prev,
      [docKey]: { name: file.name, size: file.size, type: file.type },
    }));
    markDirty();
    e.target.value = '';
  };

  const validateStep = (targetStep) => {
    setError('');
    if (targetStep === 1) {
      if (!personalInfo.fullName.trim()) {
        setError('Please enter your full name.');
        return false;
      }
      if (!personalInfo.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalInfo.email.trim())) {
        setError('Please enter a valid email address.');
        return false;
      }
      if (!personalInfo.phone.trim() || !isValidPhone(personalInfo.phone)) {
        setError('Please enter a valid mobile number (7–15 digits, with optional country code).');
        return false;
      }
      if (!personalInfo.location.trim()) {
        setError('Please enter your current location.');
        return false;
      }
      if (!isValidUrl(personalInfo.linkedin)) {
        setError('Please enter a valid LinkedIn URL (starting with http:// or https://).');
        return false;
      }
      if (!isValidUrl(personalInfo.portfolio)) {
        setError('Please enter a valid Portfolio / GitHub URL (starting with http:// or https://).');
        return false;
      }
    }
    if (targetStep === 2) {
      const primary = educationList[0];
      if (!primary?.qualification?.trim() || !primary?.degree?.trim() || !primary?.institution?.trim()) {
        setError('Please fill in qualification, degree/course name, and college/university.');
        return false;
      }
      const yr = Number(primary.graduationYear);
      if (!primary.graduationYear || Number.isNaN(yr) || yr < 1970 || yr > 2035) {
        setError('Please enter a valid graduation year (1970–2035).');
        return false;
      }
      const sc = Number(primary.score);
      if (!String(primary.score || '').trim() || Number.isNaN(sc) || sc <= 0 || sc > 100) {
        setError('Please enter a valid numeric CGPA or percentage.');
        return false;
      }
    }
    if (targetStep === 3) {
      if (professionalInfo.employmentStatus === 'Experienced') {
        if (!professionalInfo.currentCompany.trim() || !professionalInfo.currentDesignation.trim()) {
          setError('Please enter your current or previous company and job title.');
          return false;
        }
      }
      if (!professionalInfo.skills.trim()) {
        setError('Please add at least one key skill.');
        return false;
      }
    }
    if (targetStep === 4) {
      if (!selectedResumeId && localResumes.length === 0) {
        setError('Please upload or select a Resume / CV before continuing.');
        return false;
      }
      if (!selectedResumeId) {
        setError('Please select a Resume / CV.');
        return false;
      }
    }
    if (targetStep === 5 && employerQuestions.length > 0) {
      for (let idx = 0; idx < employerQuestions.length; idx += 1) {
        const q = employerQuestions[idx];
        const isReq = q?.required !== false;
        const ans = answers[idx];
        const empty = Array.isArray(ans) ? ans.length === 0 : !String(ans || '').trim();
        if (isReq && empty) {
          setError('Please answer all required employer questions before continuing.');
          return false;
        }
      }
    }
    if (targetStep === 6 && !declared) {
      setError('Please confirm the declaration before submitting.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep(step)) {
      setMaxCompletedStep((m) => Math.max(m, step));
      setStep((s) => Math.min(6, s + 1));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    for (let s = 1; s <= 6; s += 1) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/candidate/applications', {
        method: 'POST',
        body: JSON.stringify({
          jobId: job.id,
          personalInfo,
          education: educationList,
          professionalInfo: {
            ...professionalInfo,
            workHistory,
          },
          resumeId: selectedResumeId || undefined,
          coverLetter: coverLetter.trim() || undefined,
          documents,
          answers: employerQuestions.map((q, idx) => ({
            question: q.question || q,
            answer: Array.isArray(answers[idx]) ? answers[idx].join(', ') : answers[idx] || '',
          })),
        }),
      });
      const ref = res?.application?.referenceNumber || res?.application?.id || 'CONFIRMED';
      setSubmittedRef(ref);
      setSubmittedAt(res?.application?.appliedAt || new Date().toISOString());
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      onSuccess?.(res.application);
    } catch (err) {
      setError(err.message || 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.65)',
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={handleSafeClose}
    >
      <div
        className="cp-card"
        style={{
          maxWidth: 780,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleSafeClose}
          aria-label="Close application modal"
          style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <X size={20} color="#667085" />
        </button>

        {confirmDiscard && !submittedRef && (
          <div
            style={{
              padding: 14,
              borderRadius: 12,
              background: '#FEF6E6',
              border: '1px solid #F5D08A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 13, color: '#7A4F08', fontWeight: 500 }}>
              Your progress is saved as a draft. Close this wizard?
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="cp-btn cp-btn-secondary" onClick={() => setConfirmDiscard(false)}>
                Keep Editing
              </button>
              <button type="button" className="cp-btn cp-btn-primary" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )}

        {submittedRef ? (
          <div style={{ textAlign: 'center', padding: '24px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <CheckCircle2 size={54} color="#12B76A" />
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>Application Submitted!</h2>
            <p style={{ fontSize: 14, color: 'var(--cp-text-muted)', maxWidth: 440 }}>
              Your application for <strong>{job.title}</strong> at <strong>{job.company}</strong> has been received.
            </p>
            <div
              style={{
                padding: '10px 18px',
                background: '#F4EAFF',
                color: 'var(--cp-primary)',
                borderRadius: 10,
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              Reference ID: {submittedRef}
            </div>
            {submittedAt && (
              <div style={{ fontSize: 12.5, color: 'var(--cp-text-muted)' }}>
                Submitted on {new Date(submittedAt).toLocaleString()}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
              <Link to="/candidate/applications" className="cp-btn cp-btn-primary" onClick={onClose}>
                View My Applications
              </Link>
              <button type="button" className="cp-btn cp-btn-secondary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, paddingRight: 28 }}>Apply to {job.title}</h2>
              <p style={{ fontSize: 13, color: 'var(--cp-text-muted)', marginTop: 2 }}>
                {job.company} • {job.location}
              </p>
            </div>

            {/* Stepper */}
            <div
              role="tablist"
              aria-label="Application steps"
              style={{
                display: 'flex',
                gap: 6,
                flexWrap: 'nowrap',
                overflowX: 'auto',
                paddingBottom: 2,
                scrollbarWidth: 'none',
              }}
            >
              {STEPS.map((s) => {
                const Icon = s.icon;
                const active = s.id === step;
                const done = s.id < step || s.id <= maxCompletedStep;
                const canJump = s.id <= Math.max(step, maxCompletedStep + 1) && s.id <= step;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={!canJump && !done}
                    onClick={() => {
                      if (canJump || done) {
                        setError('');
                        setStep(s.id);
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 10px',
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      border: '1px solid',
                      borderColor: active ? 'var(--cp-primary)' : done ? '#12B76A' : 'var(--cp-border)',
                      background: active ? 'var(--cp-primary)' : done ? '#ECFDF3' : '#FFFFFF',
                      color: active ? '#FFFFFF' : done ? '#027A48' : 'var(--cp-text-muted)',
                      cursor: canJump || done ? 'pointer' : 'default',
                    }}
                  >
                    <Icon size={13} />
                    {s.id}. {s.label}
                  </button>
                );
              })}
            </div>

            {error && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#FEF3F2',
                  color: '#B42318',
                  fontSize: 13,
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {step === 1 && (
                <div className="cp-grid-2">
                  <div>
                    <label className="cp-label">Full Name *</label>
                    <input
                      className="cp-input"
                      value={personalInfo.fullName}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, fullName: e.target.value }); markDirty(); }}
                    />
                  </div>
                  <div>
                    <label className="cp-label">Email Address *</label>
                    <input
                      className="cp-input"
                      type="email"
                      value={personalInfo.email}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, email: e.target.value }); markDirty(); }}
                    />
                  </div>
                  <div>
                    <label className="cp-label">Mobile Number *</label>
                    <input
                      className="cp-input"
                      value={personalInfo.phone}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, phone: e.target.value }); markDirty(); }}
                      placeholder="+91 9876543210"
                    />
                  </div>
                  <div>
                    <label className="cp-label">Current Location *</label>
                    <input
                      className="cp-input"
                      value={personalInfo.location}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, location: e.target.value }); markDirty(); }}
                      placeholder="City, State"
                    />
                  </div>
                  <div>
                    <label className="cp-label">LinkedIn URL</label>
                    <input
                      className="cp-input"
                      value={personalInfo.linkedin}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, linkedin: e.target.value }); markDirty(); }}
                      placeholder="https://linkedin.com/in/..."
                    />
                  </div>
                  <div>
                    <label className="cp-label">Portfolio / GitHub URL</label>
                    <input
                      className="cp-input"
                      value={personalInfo.portfolio}
                      onChange={(e) => { setPersonalInfo({ ...personalInfo, portfolio: e.target.value }); markDirty(); }}
                      placeholder="https://github.com/..."
                    />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {educationList.map((edu, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        border: '1px solid var(--cp-border)',
                        background: idx > 0 ? '#FAF9FC' : '#FFFFFF',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 13 }}>
                          {idx === 0 ? 'Primary Education' : `Additional Education #${idx}`}
                        </strong>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEducationList((prev) => prev.filter((_, i) => i !== idx));
                              markDirty();
                            }}
                            style={{ background: 'none', border: 'none', color: '#DC4545', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}
                          >
                            <Trash2 size={14} /> Remove
                          </button>
                        )}
                      </div>
                      <div className="cp-grid-2">
                        <div>
                          <label className="cp-label">Highest Qualification {idx === 0 ? '*' : ''}</label>
                          <select
                            className="cp-select"
                            value={edu.qualification}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, qualification: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                          >
                            <option value="B.Tech / B.E.">B.Tech / B.E.</option>
                            <option value="M.Tech / M.E.">M.Tech / M.E.</option>
                            <option value="BCA / MCA">BCA / MCA</option>
                            <option value="B.Sc / M.Sc">B.Sc / M.Sc</option>
                            <option value="MBA / PGDM">MBA / PGDM</option>
                            <option value="B.Com / M.Com">B.Com / M.Com</option>
                            <option value="Diploma">Diploma</option>
                            <option value="PhD">PhD</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div>
                          <label className="cp-label">Degree / Course Name {idx === 0 ? '*' : ''}</label>
                          <input
                            className="cp-input"
                            value={edu.degree}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, degree: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                            placeholder="e.g., B.Tech Computer Science"
                          />
                        </div>
                        <div>
                          <label className="cp-label">College / University Name {idx === 0 ? '*' : ''}</label>
                          <input
                            className="cp-input"
                            value={edu.institution}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, institution: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                            placeholder="e.g., NIT Surathkal"
                          />
                        </div>
                        <div>
                          <label className="cp-label">Specialization / Department</label>
                          <input
                            className="cp-input"
                            value={edu.specialization}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, specialization: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                            placeholder="e.g., Artificial Intelligence"
                          />
                        </div>
                        <div>
                          <label className="cp-label">Graduation Year {idx === 0 ? '*' : ''}</label>
                          <input
                            className="cp-input"
                            type="number"
                            min="1970"
                            max="2035"
                            value={edu.graduationYear}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, graduationYear: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                            placeholder="2024"
                          />
                        </div>
                        <div>
                          <label className="cp-label">CGPA / Percentage {idx === 0 ? '*' : ''}</label>
                          <input
                            className="cp-input"
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            value={edu.score}
                            onChange={(e) => {
                              const next = [...educationList];
                              next[idx] = { ...edu, score: e.target.value };
                              setEducationList(next);
                              markDirty();
                            }}
                            placeholder="8.6 or 86"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="cp-btn cp-btn-secondary"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => {
                      setEducationList((prev) => [
                        ...prev,
                        { qualification: 'Other', degree: '', specialization: '', institution: '', graduationYear: '', score: '' },
                      ]);
                      markDirty();
                    }}
                  >
                    <Plus size={14} /> Add Another Education
                  </button>
                </div>
              )}

              {step === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="cp-grid-2">
                    <div>
                      <label className="cp-label">Experience Level *</label>
                      <select
                        className="cp-select"
                        value={professionalInfo.employmentStatus}
                        onChange={(e) => { setProfessionalInfo({ ...professionalInfo, employmentStatus: e.target.value }); markDirty(); }}
                      >
                        <option value="Fresher">Fresher</option>
                        <option value="Experienced">Experienced</option>
                      </select>
                    </div>
                    <div>
                      <label className="cp-label">Total Experience</label>
                      <input
                        className="cp-input"
                        value={professionalInfo.totalExperience}
                        onChange={(e) => { setProfessionalInfo({ ...professionalInfo, totalExperience: e.target.value }); markDirty(); }}
                        placeholder="e.g., 2 years 6 months"
                      />
                    </div>
                  </div>

                  {professionalInfo.employmentStatus === 'Experienced' && (
                    <div className="cp-grid-2">
                      <div>
                        <label className="cp-label">Current / Previous Company *</label>
                        <input
                          className="cp-input"
                          value={professionalInfo.currentCompany}
                          onChange={(e) => { setProfessionalInfo({ ...professionalInfo, currentCompany: e.target.value }); markDirty(); }}
                          placeholder="Company name"
                        />
                      </div>
                      <div>
                        <label className="cp-label">Current Job Title *</label>
                        <input
                          className="cp-input"
                          value={professionalInfo.currentDesignation}
                          onChange={(e) => { setProfessionalInfo({ ...professionalInfo, currentDesignation: e.target.value }); markDirty(); }}
                          placeholder="e.g., Software Engineer"
                        />
                      </div>
                      <div>
                        <label className="cp-label">Current Salary (Optional)</label>
                        <input
                          className="cp-input"
                          value={professionalInfo.currentSalary}
                          onChange={(e) => { setProfessionalInfo({ ...professionalInfo, currentSalary: e.target.value }); markDirty(); }}
                          placeholder="e.g., ₹12 LPA"
                        />
                      </div>
                      <div>
                        <label className="cp-label">Expected Salary (Optional)</label>
                        <input
                          className="cp-input"
                          value={professionalInfo.expectedSalary}
                          onChange={(e) => { setProfessionalInfo({ ...professionalInfo, expectedSalary: e.target.value }); markDirty(); }}
                          placeholder="e.g., ₹16 LPA"
                        />
                      </div>
                      <div>
                        <label className="cp-label">Notice Period</label>
                        <select
                          className="cp-select"
                          value={professionalInfo.noticePeriod}
                          onChange={(e) => { setProfessionalInfo({ ...professionalInfo, noticePeriod: e.target.value }); markDirty(); }}
                        >
                          <option value="Immediate">Immediate</option>
                          <option value="15 Days">15 Days</option>
                          <option value="30 Days">30 Days</option>
                          <option value="60 Days">60 Days</option>
                          <option value="90 Days">90 Days</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="cp-label">Key Skills *</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="cp-input"
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addSkillTag();
                          }
                        }}
                        placeholder="Type a skill and press Enter (e.g., React)"
                      />
                      <button type="button" className="cp-btn cp-btn-secondary" onClick={addSkillTag}>
                        Add
                      </button>
                    </div>
                    {skillTags.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                        {skillTags.map((tag) => (
                          <span
                            key={tag}
                            className="jn-badge jn-badge-purple"
                            style={{ cursor: 'pointer' }}
                            onClick={() => removeSkillTag(tag)}
                            title="Click to remove"
                          >
                            {tag} ×
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="cp-label">Professional Summary</label>
                    <textarea
                      className="cp-textarea"
                      value={professionalInfo.summary}
                      onChange={(e) => { setProfessionalInfo({ ...professionalInfo, summary: e.target.value }); markDirty(); }}
                      placeholder="Brief overview of your experience and strengths..."
                    />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div>
                    <label className="cp-label">Select Saved Resume *</label>
                    <select
                      className="cp-select"
                      value={selectedResumeId}
                      onChange={(e) => { setSelectedResumeId(e.target.value); markDirty(); }}
                    >
                      <option value="">-- Choose a resume --</option>
                      {localResumes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title || r.fileName} ({r.fileName})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="cp-label">Or Upload New Resume / CV (PDF, DOC, DOCX • Max 5MB) *</label>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 14px',
                        borderRadius: 10,
                        border: '1px dashed var(--cp-primary)',
                        background: '#FAF9FC',
                        color: 'var(--cp-primary)',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Upload size={15} />
                      {uploadingDoc === 'resume' ? 'Uploading...' : 'Choose Resume File'}
                      <input type="file" accept=".pdf,.doc,.docx" hidden onChange={handleResumeUpload} />
                    </label>
                  </div>

                  <div className="cp-grid-2">
                    {[
                      { key: 'photo', label: 'Profile Photograph (Optional)', accept: '.jpg,.jpeg,.png,.webp', regex: /\.(jpg|jpeg|png|webp)$/i },
                      { key: 'educationCert', label: 'Educational Certificates (Optional)', accept: '.pdf,.jpg,.jpeg,.png', regex: /\.(pdf|jpg|jpeg|png)$/i },
                      { key: 'experienceCert', label: 'Experience Certificates (Optional)', accept: '.pdf,.jpg,.jpeg,.png', regex: /\.(pdf|jpg|jpeg|png)$/i },
                      { key: 'otherDoc', label: 'Other Supporting Docs (Optional)', accept: '.pdf,.doc,.docx,.jpg,.png', regex: /\.(pdf|doc|docx|jpg|jpeg|png)$/i },
                    ].map((docItem) => (
                      <div key={docItem.key}>
                        <label className="cp-label">{docItem.label}</label>
                        {documents[docItem.key] ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--cp-border)', fontSize: 12.5 }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {documents[docItem.key].name}
                            </span>
                            <button
                              type="button"
                              onClick={() => { setDocuments((p) => ({ ...p, [docItem.key]: null })); markDirty(); }}
                              style={{ background: 'none', border: 'none', color: '#DC4545', cursor: 'pointer', fontSize: 12 }}
                            >
                              Remove
                            </button>
                          </div>
                        ) : (
                          <label className="cp-btn cp-btn-secondary" style={{ width: '100%', justifyContent: 'flex-start', fontSize: 12.5, cursor: 'pointer' }}>
                            <Upload size={14} /> Upload File
                            <input
                              type="file"
                              accept={docItem.accept}
                              hidden
                              onChange={handleOptionalDocUpload(docItem.key, docItem.regex, docItem.label)}
                            />
                          </label>
                        )}
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="cp-label">Cover Letter / Note to Recruiter (Optional)</label>
                    <textarea
                      className="cp-textarea"
                      value={coverLetter}
                      onChange={(e) => { setCoverLetter(e.target.value); markDirty(); }}
                      placeholder="Write a brief note explaining why you are a strong fit for this role..."
                    />
                  </div>
                </div>
              )}

              {step === 5 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {employerQuestions.length === 0 ? (
                    <div className="cp-empty" style={{ padding: 24 }}>
                      No additional employer questions for this role. Click Next to review your application.
                    </div>
                  ) : (
                    employerQuestions.map((q, idx) => {
                      const qText = q.question || q;
                      const qType = q.type || 'textarea';
                      const isReq = q.required !== false;
                      const options = Array.isArray(q.options) ? q.options : [];
                      return (
                        <div key={idx}>
                          <label className="cp-label">
                            {idx + 1}. {qText} {isReq ? '*' : '(Optional)'}
                          </label>
                          {qType === 'yesno' ? (
                            <div style={{ display: 'flex', gap: 12 }}>
                              {['Yes', 'No'].map((opt) => (
                                <label key={opt} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, cursor: 'pointer' }}>
                                  <input
                                    type="radio"
                                    name={`q_${idx}`}
                                    checked={answers[idx] === opt}
                                    onChange={() => { setAnswers({ ...answers, [idx]: opt }); markDirty(); }}
                                  />
                                  {opt}
                                </label>
                              ))}
                            </div>
                          ) : qType === 'select' || qType === 'single-choice' ? (
                            <select
                              className="cp-select"
                              value={answers[idx] || ''}
                              onChange={(e) => { setAnswers({ ...answers, [idx]: e.target.value }); markDirty(); }}
                            >
                              <option value="">-- Select an option --</option>
                              {options.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : qType === 'number' || qType === 'date' || qType === 'text' ? (
                            <input
                              className="cp-input"
                              type={qType}
                              value={answers[idx] || ''}
                              onChange={(e) => { setAnswers({ ...answers, [idx]: e.target.value }); markDirty(); }}
                              placeholder="Type your answer..."
                            />
                          ) : (
                            <textarea
                              className="cp-textarea"
                              value={answers[idx] || ''}
                              onChange={(e) => { setAnswers({ ...answers, [idx]: e.target.value }); markDirty(); }}
                              placeholder="Type your answer..."
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {step === 6 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 12, background: '#FAF9FC', border: '1px solid var(--cp-border)', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>Personal Information</strong>
                      <button type="button" onClick={() => setStep(1)} style={{ background: 'none', border: 'none', color: 'var(--cp-primary)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                    <div style={{ color: 'var(--cp-text-muted)' }}>
                      {personalInfo.fullName} • {personalInfo.email} • {personalInfo.phone} • {personalInfo.location}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--cp-border)' }}>
                      <strong>Education ({educationList.length})</strong>
                      <button type="button" onClick={() => setStep(2)} style={{ background: 'none', border: 'none', color: 'var(--cp-primary)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                    <div style={{ color: 'var(--cp-text-muted)' }}>
                      {educationList[0]?.qualification} ({educationList[0]?.degree}) — {educationList[0]?.institution} ({educationList[0]?.graduationYear})
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--cp-border)' }}>
                      <strong>Professional & Skills</strong>
                      <button type="button" onClick={() => setStep(3)} style={{ background: 'none', border: 'none', color: 'var(--cp-primary)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                    <div style={{ color: 'var(--cp-text-muted)' }}>
                      {professionalInfo.employmentStatus} ({professionalInfo.totalExperience}) • Skills: {professionalInfo.skills}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--cp-border)' }}>
                      <strong>Documents</strong>
                      <button type="button" onClick={() => setStep(4)} style={{ background: 'none', border: 'none', color: 'var(--cp-primary)', cursor: 'pointer', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Edit3 size={12} /> Edit
                      </button>
                    </div>
                    <div style={{ color: 'var(--cp-text-muted)' }}>
                      Resume: {localResumes.find((r) => r.id === selectedResumeId)?.title || localResumes.find((r) => r.id === selectedResumeId)?.fileName || 'Selected'}
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={declared}
                      onChange={(e) => setDeclared(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      I confirm that all information provided in this application is accurate and complete to the best of my knowledge.
                    </span>
                  </label>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid var(--cp-border)' }}>
                <button
                  type="button"
                  className="cp-btn cp-btn-secondary"
                  disabled={step === 1}
                  onClick={() => {
                    setError('');
                    setStep((s) => Math.max(1, s - 1));
                  }}
                >
                  <ChevronLeft size={16} /> Previous
                </button>

                {step < 6 ? (
                  <button type="button" className="cp-btn cp-btn-primary" onClick={handleNext}>
                    Next <ChevronRight size={16} />
                  </button>
                ) : (
                  <button type="submit" className="cp-btn cp-btn-primary" disabled={submitting}>
                    {submitting ? 'Submitting...' : 'Submit Application'}
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
