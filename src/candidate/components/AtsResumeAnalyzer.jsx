import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.txt', '.png', '.jpg', '.jpeg', '.webp', '.tiff', '.tif'];

const INITIAL_STAGES = [
  { key: 'validation', label: 'File Validation', status: 'pending', detail: 'Waiting for file' },
  { key: 'reading', label: 'Document Reading', status: 'pending', detail: 'Pending' },
  { key: 'ocr', label: 'OCR Processing', status: 'pending', detail: 'Pending' },
  { key: 'parsing', label: 'Resume Parsing', status: 'pending', detail: 'Pending' },
  { key: 'structure', label: 'Resume Structure Analysis', status: 'pending', detail: 'Pending' },
  { key: 'prep', label: 'ATS Analysis Preparation', status: 'pending', detail: 'Pending' },
];

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file from disk.'));
    reader.readAsDataURL(file);
  });
}

export default function AtsResumeAnalyzer({ apiFetch, candidate }) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [stages, setStages] = useState(INITIAL_STAGES);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [extractionMeta, setExtractionMeta] = useState(null);
  const [resumeInfo, setResumeInfo] = useState(null);
  const [resumeQuality, setResumeQuality] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  useEffect(() => {
    let active = true;
    apiFetch('/api/candidate/resumes/current')
      .then((res) => {
        if (!active || !res?.job) return;
        const j = res.job;
        setJobId(j.id);
        setSelectedFile({
          name: j.fileName,
          size: j.fileSizeBytes,
          ext: j.ext || '',
        });
        if (Array.isArray(j.stages)) setStages(j.stages);
        if (j.status === 'completed') {
          setUploadProgress(100);
          setExtractionMeta({
            docType: j.docType,
            pageCount: j.pageCount,
            usedOcr: j.usedOcr,
            warnings: j.warnings || [],
          });
          setResumeInfo(j.resumeInfo || null);
          setResumeQuality(j.resumeQuality || null);
          setResumeText(j.extractedText || '');
        } else if (j.status === 'failed') {
          setScanError(j.error || 'Resume processing failed.');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiFetch]);

  const [jdText, setJdText] = useState('');
  const [resumeText, setResumeText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [analysis, setAnalysis] = useState(null);

  const updateStage = (key, status, detail) => {
    setStages((prev) => prev.map((s) => (s.key === key ? { ...s, status, detail } : s)));
  };

  const resetUpload = async () => {
    const currentJobId = jobId;
    setSelectedFile(null);
    setUploadProgress(0);
    setStages(INITIAL_STAGES);
    setScanError('');
    setExtractionMeta(null);
    setResumeInfo(null);
    setResumeQuality(null);
    setResumeText('');
    setAnalysis(null);
    setJobId(null);
    setProfileSavedMsg('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (currentJobId) {
      try {
        await apiFetch(`/api/candidate/resumes/${currentJobId}`, { method: 'DELETE' });
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  const handleRetry = async () => {
    if (!jobId || scanning) return;
    setScanning(true);
    setScanError('');
    setUploadProgress(40);
    updateStage('reading', 'active', 'Retrying document extraction...');
    try {
      const data = await apiFetch(`/api/candidate/resumes/${jobId}/retry`, {
        method: 'POST',
        timeoutMs: 120000,
      });
      setUploadProgress(100);
      if (Array.isArray(data.stages)) {
        setStages(data.stages);
      }
      setExtractionMeta({
        docType: data.docType,
        pageCount: data.pageCount,
        usedOcr: data.usedOcr,
        warnings: data.warnings || [],
      });
      setResumeInfo(data.resumeInfo);
      setResumeQuality(data.resumeQuality);
      setResumeText(data.extractedText || '');
    } catch (err) {
      const msg = err?.message || 'Retry failed.';
      updateStage('reading', 'error', 'Extraction failed');
      updateStage('ocr', 'error', 'Stopped');
      setScanError(msg);
      setUploadProgress(0);
    } finally {
      setScanning(false);
    }
  };

  const handleSaveToProfile = async () => {
    if (!jobId || !resumeInfo || savingProfile) return;
    setSavingProfile(true);
    setProfileSavedMsg('');
    try {
      await apiFetch(`/api/candidate/resumes/${jobId}/save-to-profile`, {
        method: 'POST',
        body: JSON.stringify({ resumeInfo }),
      });
      setProfileSavedMsg('Extracted resume details saved to your candidate profile.');
    } catch (err) {
      setScanError(err?.message || 'Failed to save to profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const processFile = async (file) => {
    if (!file || scanning) return;
    if (selectedFile && selectedFile.name === file.name && selectedFile.size === file.size && !scanError) {
      setScanError('This file is already uploaded. Remove or choose a different file.');
      return;
    }

    setScanError('');
    setAnalysisError('');
    setAnalysis(null);
    setStages(INITIAL_STAGES);
    setSelectedFile({
      name: file.name,
      size: file.size,
      ext: file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '',
    });

    const ext = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '';
    updateStage('validation', 'active', 'Validating file format and size...');

    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      updateStage('validation', 'error', `Unsupported format (${ext || 'unknown'})`);
      setScanError(`Unsupported file format. Please upload a PDF, DOCX, TXT, PNG, JPG, WEBP, or TIFF file.`);
      return;
    }
    if (file.size === 0) {
      updateStage('validation', 'error', 'File is empty (0 bytes)');
      setScanError('Uploaded file is empty (0 bytes).');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      updateStage('validation', 'error', 'Exceeds 10 MB limit');
      setScanError('File exceeds the maximum allowed size of 10 MB.');
      return;
    }
    updateStage('validation', 'completed', 'Format and size verified');

    setScanning(true);
    setUploadProgress(5);
    updateStage('reading', 'active', 'Uploading & reading document...');

    try {
      const fileBase64 = await readFileAsBase64(file, (pct) => {
        setUploadProgress(Math.min(45, Math.round(pct * 0.45)));
      });
      setUploadProgress(55);
      updateStage('reading', 'active', 'Extracting text from document...');
      updateStage('ocr', 'active', 'Checking for scanned pages...');

      const data = await apiFetch('/api/candidate/resumes/upload-extract', {
        method: 'POST',
        timeoutMs: 120000,
        body: JSON.stringify({ fileName: file.name, fileBase64 }),
      });

      setUploadProgress(100);
      if (data.jobId) setJobId(data.jobId);
      if (Array.isArray(data.stages)) {
        setStages(data.stages);
      } else {
        updateStage('reading', 'completed', `Extracted ${data.pageCount || 1} page(s)`);
        if (data.usedOcr) {
          updateStage('ocr', 'completed', `OCR processed ${data.ocrPagesProcessed || data.pageCount} page(s)`);
        } else {
          updateStage('ocr', 'skipped', 'Selectable text found (OCR not needed)');
        }
        updateStage('parsing', 'completed', 'Identified personal, skills & education');
        updateStage(
          'structure',
          'completed',
          `Section completeness: ${data.resumeQuality?.sectionCompletenessPct ?? 0}%`
        );
        updateStage('prep', 'completed', 'Ready for ATS comparison');
      }

      setExtractionMeta({
        docType: data.docType,
        pageCount: data.pageCount,
        usedOcr: data.usedOcr,
        warnings: data.warnings || [],
      });
      setResumeInfo(data.resumeInfo);
      setResumeQuality(data.resumeQuality);
      setResumeText(data.extractedText || '');
    } catch (err) {
      const msg = err?.message || 'Failed to extract resume document.';
      if (err?.data?.jobId) setJobId(err.data.jobId);
      if (Array.isArray(err?.data?.stages)) {
        setStages(err.data.stages);
      } else {
        updateStage('reading', 'error', msg);
        updateStage('ocr', 'error', 'Stopped');
      }
      setResumeInfo(null);
      setResumeQuality(null);
      setExtractionMeta(null);
      setResumeText('');
      setScanError(msg);
      setUploadProgress(0);
    } finally {
      setScanning(false);
    }
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (analyzing || scanning) return;
    if (!jdText.trim()) {
      setAnalysisError('Please paste a target job description before running ATS analysis.');
      return;
    }
    const effectiveResumeText = resumeText.trim() || candidate?.summary || '';
    if (!effectiveResumeText) {
      setAnalysisError('Please upload a resume or paste resume text to run ATS analysis.');
      return;
    }

    setAnalyzing(true);
    setAnalysisError('');
    try {
      const data = await apiFetch('/api/candidate/resumes/analyze', {
        method: 'POST',
        body: JSON.stringify({
          jobDescription: jdText,
          resumeText: effectiveResumeText,
          parsedResumeOverride: resumeInfo,
        }),
      });
      setAnalysis(data);
    } catch (err) {
      setAnalysisError(err?.message || 'ATS analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const scoreValue = analysis?.overallScore ?? analysis?.score ?? 0;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scoreValue / 100) * circumference;

  return (
    <div className="cp-card" style={{ padding: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <FileSearch size={20} style={{ color: 'var(--cp-primary)' }} />
        <h2 style={{ margin: 0, fontSize: 18 }}>ATS & Job Description Analyzer</h2>
      </div>
      <p style={{ fontSize: 13, color: 'var(--cp-muted)', marginTop: 0, marginBottom: 16 }}>
        Upload your resume (PDF, DOCX, TXT) or paste resume text, then add a target job description for real-time ATS matching.
      </p>

      {/* Resume Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const file = e.dataTransfer?.files?.[0];
          if (file) processFile(file);
        }}
        style={{
          border: `2px dashed ${dragActive ? 'var(--cp-primary)' : 'var(--cp-border)'}`,
          borderRadius: 12,
          padding: 16,
          textAlign: 'center',
          background: dragActive ? 'rgba(99, 102, 241, 0.06)' : 'var(--cp-bg)',
          marginBottom: 14,
          transition: 'border-color 0.2s, background 0.2s',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.txt,.png,.jpg,.jpeg,.webp,.tiff,.tif"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) processFile(file);
          }}
        />
        {!selectedFile ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <Upload size={22} style={{ color: 'var(--cp-primary)' }} />
            <div style={{ fontSize: 13, fontWeight: 600 }}>
              Drag & drop your resume here, or{' '}
              <button
                type="button"
                className="cp-btn cp-btn-ghost"
                style={{ padding: '2px 8px', fontSize: 13 }}
                onClick={() => fileInputRef.current?.click()}
              >
                Browse File
              </button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--cp-muted)' }}>
              Supports PDF, DOCX, TXT (Max 10 MB)
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={18} style={{ color: 'var(--cp-primary)' }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{selectedFile.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--cp-muted)' }}>
                    {formatBytes(selectedFile.size)} • {selectedFile.ext.replace('.', '').toUpperCase()}
                    {extractionMeta?.pageCount ? ` • ${extractionMeta.pageCount} page(s)` : ''}
                    {extractionMeta?.usedOcr ? ' • OCR Applied' : ''}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="cp-btn cp-btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={scanning}
                >
                  <RefreshCw size={13} /> Replace
                </button>
                <button
                  type="button"
                  className="cp-btn cp-btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={resetUpload}
                  disabled={scanning}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>

            {scanning && (
              <div style={{ width: '100%', height: 6, borderRadius: 99, background: 'var(--cp-border)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${uploadProgress}%`,
                    height: '100%',
                    background: 'var(--cp-primary)',
                    transition: 'width 0.25s ease',
                  }}
                />
              </div>
            )}

            {/* 6-Stage Processing Status */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 6 }}>
              {stages.map((st) => (
                <div
                  key={st.key}
                  style={{
                    padding: '6px 8px',
                    borderRadius: 8,
                    border: '1px solid var(--cp-border)',
                    fontSize: 11,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  {st.status === 'completed' && <CheckCircle2 size={13} style={{ color: '#16a34a', flexShrink: 0 }} />}
                  {st.status === 'active' && <Loader2 size={13} className="spin" style={{ color: 'var(--cp-primary)', flexShrink: 0 }} />}
                  {st.status === 'error' && <XCircle size={13} style={{ color: '#dc2626', flexShrink: 0 }} />}
                  {(st.status === 'pending' || st.status === 'skipped') && (
                    <AlertCircle size={13} style={{ color: 'var(--cp-muted)', flexShrink: 0 }} />
                  )}
                  <div style={{ overflow: 'hidden' }}>
                    <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {st.label}
                    </div>
                    <div style={{ color: 'var(--cp-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {st.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {scanError && (
        <div className="cp-alert cp-alert-error" style={{ marginBottom: 12, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span>{scanError}</span>
          {jobId && (
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              style={{ fontSize: 12, padding: '4px 10px', flexShrink: 0 }}
              onClick={handleRetry}
              disabled={scanning}
            >
              <RefreshCw size={13} /> Retry Processing
            </button>
          )}
        </div>
      )}

      {resumeInfo && jobId && !scanError && (
        <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '8px 12px', borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.22)', fontSize: 13 }}>
          <span>
            {profileSavedMsg || `Extracted: ${resumeInfo.personal?.fullName || 'Candidate'} • ${resumeInfo.skills?.all?.length || 0} skill(s) detected`}
          </span>
          <button
            type="button"
            className="cp-btn cp-btn-primary"
            style={{ fontSize: 12, padding: '5px 12px', flexShrink: 0 }}
            onClick={handleSaveToProfile}
            disabled={savingProfile}
          >
            {savingProfile ? 'Saving...' : 'Save to Profile'}
          </button>
        </div>
      )}

      {/* Job Description & Resume Text Form */}
      <form onSubmit={handleAnalyze} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <textarea
            className="cp-input"
            rows={4}
            placeholder="Paste target Job Description here..."
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            required
          />
          {jdText && (
            <button
              type="button"
              className="cp-btn cp-btn-ghost"
              style={{ position: 'absolute', top: 6, right: 6, padding: '2px 8px', fontSize: 11 }}
              onClick={() => setJdText('')}
            >
              Clear
            </button>
          )}
        </div>

        <textarea
          className="cp-input"
          rows={3}
          placeholder="Optional: Paste resume text (or upload a file above to auto-populate)..."
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
        />

        {analysisError && <div className="cp-alert cp-alert-error">{analysisError}</div>}

        <button type="submit" className="cp-btn cp-btn-primary" disabled={analyzing || scanning}>
          <Sparkles size={16} /> {analyzing ? 'Running ATS Analysis...' : 'Run Local ATS Analysis'}
        </button>
      </form>

      {/* Detailed Results Dashboard */}
      {analysis && (
        <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* A. Overall ATS Score */}
          <div style={{ padding: 16, borderRadius: 12, background: 'var(--cp-bg)', border: '1px solid var(--cp-border)', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <svg width="88" height="88" viewBox="0 0 88 88">
              <circle cx="44" cy="44" r={radius} fill="none" stroke="var(--cp-border)" strokeWidth="8" />
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke="var(--cp-primary)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                transform="rotate(-90 44 44)"
              />
              <text x="44" y="49" textAnchor="middle" fontSize="18" fontWeight="700" fill="currentColor">
                {scoreValue}%
              </text>
            </svg>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <strong style={{ fontSize: 16 }}>ATS Compatibility Score</strong>
                <span className="cp-badge cp-badge-primary">{analysis.compatibilityStatus}</span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--cp-muted)' }}>{analysis.disclaimer}</p>
            </div>
          </div>

          {/* Category Breakdown */}
          {analysis.categoryScores && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
              {[
                ['Skills (30%)', analysis.categoryScores.skillMatchPct],
                ['Keywords (25%)', analysis.categoryScores.keywordMatchPct],
                ['Experience (15%)', analysis.categoryScores.experienceRelevancePct],
                ['Education (10%)', analysis.categoryScores.educationRelevancePct],
                ['Projects (10%)', analysis.categoryScores.projectRelevancePct],
                ['Certs (10%)', analysis.categoryScores.certificationRelevancePct],
              ].map(([label, val]) => (
                <div key={label} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--cp-border)', fontSize: 12 }}>
                  <div style={{ color: 'var(--cp-muted)' }}>{label}</div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{val ?? 0}%</div>
                </div>
              ))}
            </div>
          )}

          {/* C & D. Matched & Missing Skills */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', fontSize: 13 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Matched Skills ({analysis.matchedSkills?.length || 0})</strong>
              <div style={{ color: '#16a34a' }}>
                {analysis.matchedSkills?.length > 0 ? analysis.matchedSkills.join(', ') : 'None detected'}
              </div>
            </div>
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', fontSize: 13 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Missing Skills ({analysis.missingSkills?.length || 0})</strong>
              <div style={{ color: '#dc2626' }}>
                {analysis.missingSkills?.length > 0 ? analysis.missingSkills.join(', ') : 'No major skill gaps detected'}
              </div>
            </div>
          </div>

          {/* E. Keyword Analysis */}
          <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', fontSize: 13 }}>
            <div style={{ marginBottom: 6 }}>
              <strong>Matched Keywords:</strong>{' '}
              {analysis.matchedKeywords?.length > 0 ? analysis.matchedKeywords.join(', ') : 'None'}
            </div>
            <div>
              <strong>Missing Keywords:</strong>{' '}
              <span style={{ color: 'var(--cp-muted)' }}>
                {analysis.missingKeywords?.length > 0 ? analysis.missingKeywords.join(', ') : 'None'}
              </span>
            </div>
          </div>

          {/* B. Extracted Resume Information */}
          {analysis.resumeInfo && (
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', fontSize: 13 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Extracted Resume Information</strong>
              <div>Name: {analysis.resumeInfo.personal?.fullName} • Email: {analysis.resumeInfo.personal?.email} • Phone: {analysis.resumeInfo.personal?.phone}</div>
              <div>Education: {analysis.resumeInfo.education?.degree} ({analysis.resumeInfo.education?.graduationYear})</div>
              <div>Experience: {analysis.resumeInfo.professional?.totalExperience}</div>
            </div>
          )}

          {/* F, G, H. Quality & Improvements */}
          {(analysis.improvementSuggestions?.length > 0 || analysis.recommendedImprovements?.length > 0) && (
            <div style={{ padding: 12, borderRadius: 10, border: '1px solid var(--cp-border)', fontSize: 13 }}>
              <strong style={{ display: 'block', marginBottom: 6 }}>Improvement Suggestions</strong>
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {[...(analysis.improvementSuggestions || []), ...(analysis.recommendedImprovements || [])].map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
