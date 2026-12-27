import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createCompanyRouter } from './companyRoutes.js';
import { createSuperAdminRouter } from './superAdminRoutes.js';
import { createExamRouter } from './examRoutes.js';
import { createResumeRouter } from './resumeRoutes.js';
import { createAutomationRouter } from './automationRoutes.js';
import { createNetworkMlRouter } from './networkMlRoutes.js';
import { createMessagingRouter } from './messagingRoutes.js';
import {
  ensureAdvertisementCollections,
  getEligibleAdvertisements,
  syncAdvertisementStatuses,
} from './advertisementRoutes.js';
import { pool, initPostgresSchema, checkPostgresHealth, closePostgresPool } from './db/postgres.js';
import { initRedis, checkRedisHealth, closeRedis } from './db/redis.js';
import { initMongo, checkMongoHealth, closeMongo } from './db/mongo.js';
import { initElasticsearch, checkElasticsearchHealth } from './db/elasticsearch.js';
import { checkSupabaseHealth } from './db/supabase.js';
import { runMigrations } from './db/migrate.js';
import { requestIdMiddleware, payloadMonitorMiddleware, requestTimeoutMiddleware } from './middleware/infra.js';
import { globalApiRateLimit, createCategoryRateLimit, sqlInjectionGuardMiddleware } from './middleware/security.js';
import { hashPassword, verifyPassword } from './utils/password.js';
import {
  extractResumeDocument,
  parseResumeInformation,
  analyzeResumeStructure,
  analyzeAtsMatch,
} from './ml/atsAnalyzer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const PORT = process.env.PORT || 5000;
const TOKEN_SECRET = process.env.CANDIDATE_TOKEN_SECRET || 'jobnest-dev-secret-key-change-in-prod';

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_DB = {
  candidates: [],
  resumes: [],
  applications: [],
  savedJobs: [],
  followedCompanies: [],
  messages: [],
  notifications: [],
  jobAlerts: [],
  supportTickets: [],
  resetTokens: [],
  verifyTokens: [],
  jobs: [
    {
      id: 'job-1',
      title: 'Senior Frontend Engineer',
      companyId: 'comp-1',
      company: 'TCS Digital',
      location: 'Bengaluru, Karnataka',
      workMode: 'Hybrid',
      employmentType: 'Full-time',
      experience: '3-6 years',
      salary: '₹18L - ₹26L',
      industry: 'IT Services',
      postedAt: '2026-12-14',
      deadline: '2027-01-15',
      skills: ['React', 'TypeScript', 'Tailwind CSS', 'REST APIs'],
      description: 'Build modern enterprise web applications with React and TypeScript.',
      responsibilities: [
        'Architect reusable UI components and design systems.',
        'Collaborate with product and backend teams on API contracts.',
        'Optimize Core Web Vitals and accessibility.',
      ],
    },
    {
      id: 'job-2',
      title: 'Full Stack Developer (Node + React)',
      companyId: 'comp-2',
      company: 'Flipkart',
      location: 'Bengaluru, Karnataka',
      workMode: 'On-site',
      employmentType: 'Full-time',
      experience: '2-5 years',
      salary: '₹22L - ₹32L',
      industry: 'E-Commerce',
      postedAt: '2026-12-15',
      deadline: '2027-01-20',
      skills: ['React', 'Node.js', 'PostgreSQL', 'Docker'],
      description: 'Scale high-throughput e-commerce experiences for millions of shoppers.',
      responsibilities: [
        'Develop end-to-end features across React and Node.js.',
        'Write unit and integration tests for critical flows.',
      ],
    },
    {
      id: 'job-3',
      title: 'Product Designer (UI/UX)',
      companyId: 'comp-3',
      company: 'Swiggy',
      location: 'Remote',
      workMode: 'Remote',
      employmentType: 'Full-time',
      experience: '2-4 years',
      salary: '₹15L - ₹22L',
      industry: 'Consumer Tech',
      postedAt: '2026-12-12',
      deadline: '2027-01-10',
      skills: ['Figma', 'Design Systems', 'Prototyping', 'User Research'],
      description: 'Craft intuitive consumer ordering and delivery workflows.',
      responsibilities: [
        'Lead end-to-end product design from discovery to handoff.',
        'Maintain and evolve the Swiggy design system.',
      ],
    },
    {
      id: 'job-4',
      title: 'Data Analyst',
      companyId: 'comp-4',
      company: 'PhonePe',
      location: 'Pune, Maharashtra',
      workMode: 'Hybrid',
      employmentType: 'Full-time',
      experience: '1-3 years',
      salary: '₹12L - ₹18L',
      industry: 'Fintech',
      postedAt: '2026-12-10',
      deadline: '2027-01-05',
      skills: ['SQL', 'Python', 'Power BI', 'Statistics'],
      description: 'Turn payment telemetry into actionable product insights.',
      responsibilities: [
        'Build executive dashboards and funnel analyses.',
        'Partner with growth teams on A/B experiments.',
      ],
    },
    {
      id: 'job-5',
      title: 'Software Engineer Intern',
      companyId: 'comp-5',
      company: 'Zoho',
      location: 'Chennai, Tamil Nadu',
      workMode: 'On-site',
      employmentType: 'Internship',
      experience: '0-1 years',
      salary: '₹35,000/month',
      industry: 'SaaS',
      postedAt: '2026-12-15',
      deadline: '2027-01-25',
      skills: ['JavaScript', 'Java', 'HTML', 'CSS'],
      description: 'Work alongside senior engineers on Zoho cloud productivity suites.',
      responsibilities: [
        'Implement UI modules and bug fixes.',
        'Participate in code reviews and sprint ceremonies.',
      ],
    },
  ],
  companies: [
    {
      id: 'comp-1',
      name: 'TCS Digital',
      industry: 'IT Services & Consulting',
      size: '10,000+ employees',
      location: 'Bengaluru, India',
      description: 'Global leader in IT services, consulting, and business solutions.',
      recruiter: { name: 'Ananya Sharma', role: 'Talent Acquisition Lead', authorized: true },
    },
    {
      id: 'comp-2',
      name: 'Flipkart',
      industry: 'E-Commerce',
      size: '5,000-10,000 employees',
      location: 'Bengaluru, India',
      description: 'India’s leading e-commerce marketplace empowering millions of sellers.',
      recruiter: { name: 'Rohan Verma', role: 'Senior Tech Recruiter', authorized: true },
    },
    {
      id: 'comp-3',
      name: 'Swiggy',
      industry: 'Consumer Tech',
      size: '5,000+ employees',
      location: 'Bengaluru, India',
      description: 'On-demand convenience platform transforming urban food and grocery delivery.',
      recruiter: { name: 'Meera Nair', role: 'Design & Product Recruiter', authorized: true },
    },
    {
      id: 'comp-4',
      name: 'PhonePe',
      industry: 'Fintech',
      size: '3,000+ employees',
      location: 'Pune, India',
      description: 'Digital payments and financial services platform.',
      recruiter: { name: 'Karthik Rao', role: 'Analytics Hiring Partner', authorized: true },
    },
    {
      id: 'comp-5',
      name: 'Zoho',
      industry: 'SaaS',
      size: '10,000+ employees',
      location: 'Chennai, India',
      description: 'Operating system for business with 55+ cloud applications.',
      recruiter: { name: 'Divya Krishnan', role: 'Campus & Early Talent', authorized: true },
    },
  ],
  courses: [
    {
      id: 'course-1',
      title: 'System Design for Frontend Engineers',
      provider: 'JobNest Learning (Integrated)',
      type: 'integrated',
      duration: '4h 30m',
      level: 'Intermediate',
      skills: ['React', 'Performance', 'Architecture'],
    },
    {
      id: 'course-2',
      title: 'SQL & Data Modeling for Product Analytics',
      provider: 'JobNest Learning (Integrated)',
      type: 'integrated',
      duration: '3h 15m',
      level: 'Beginner',
      skills: ['SQL', 'Analytics'],
    },
    {
      id: 'course-3',
      title: 'Full-Stack TypeScript & Node.js',
      provider: 'Coursera (External)',
      type: 'external',
      url: 'https://www.coursera.org',
      duration: '12h',
      level: 'Intermediate',
      skills: ['TypeScript', 'Node.js'],
    },
  ],
};

let memoryDb = null;
const TMP_DB_PATH = '/tmp/jobnest-db.json';
let pgWriteQueue = Promise.resolve();

function persistToPostgres(db) {
  if (!pool) return;
  const snapshot = JSON.stringify(db);
  pgWriteQueue = pgWriteQueue
    .then(() =>
      pool.query(
        `INSERT INTO portal_state (key, data, version, updated_at)
         VALUES ('main', $1::jsonb, 1, NOW())
         ON CONFLICT (key) DO UPDATE
         SET data = EXCLUDED.data,
             version = portal_state.version + 1,
             updated_at = NOW()`,
        [snapshot]
      )
    )
    .catch((err) => {
      console.error('PostgreSQL portal_state write error:', err.message);
    });
}

async function hydrateDbFromPostgres() {
  if (!pool) return;
  try {
    const res = await pool.query("SELECT data FROM portal_state WHERE key = 'main'");
    if (res.rows.length > 0 && res.rows[0].data) {
      memoryDb = res.rows[0].data;
      console.log('Loaded portal_state from PostgreSQL.');
    } else {
      const localData = readDb();
      await pool.query(
        `INSERT INTO portal_state (key, data, version, updated_at)
         VALUES ('main', $1::jsonb, 1, NOW())
         ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify(localData)]
      );
      console.log('Migrated local db.json into PostgreSQL portal_state.');
    }
  } catch (err) {
    console.error('PostgreSQL hydrate error:', err.message);
  }
}

function readDb() {
  if (memoryDb) return memoryDb;
  try {
    if (fs.existsSync(TMP_DB_PATH)) {
      memoryDb = JSON.parse(fs.readFileSync(TMP_DB_PATH, 'utf-8'));
      return memoryDb;
    }
  } catch {
    // ignore tmp read error
  }
  if (!fs.existsSync(DB_PATH)) {
    try {
      fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
    } catch {
      // read-only filesystem fallback
    }
    memoryDb = structuredClone(DEFAULT_DB);
    return memoryDb;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  memoryDb = JSON.parse(raw);
  return memoryDb;
}

function writeDb(db) {
  memoryDb = db;
  persistToPostgres(db);
  const serialized = JSON.stringify(db, null, 2);
  try {
    fs.writeFileSync(DB_PATH, serialized);
  } catch {
    try {
      fs.writeFileSync(TMP_DB_PATH, serialized);
    } catch {
      // keep in memoryDb if filesystem is completely read-only
    }
  }
}

function signToken(payload, expiresInMs = 7 * 24 * 60 * 60 * 1000) {
  const data = { ...payload, exp: Date.now() + expiresInMs };
  const encoded = Buffer.from(JSON.stringify(data)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    if (!data || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

// Simple in-memory rate limiter for auth endpoints
const rateBuckets = new Map();
function rateLimit(maxRequests = 20, windowMs = 60 * 1000) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + windowMs;
    }
    bucket.count += 1;
    rateBuckets.set(key, bucket);
    if (bucket.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
    }
    next();
  };
}

function requireCandidateAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'candidate') {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  req.candidateId = payload.id;
  next();
}

function sanitizeCandidate(c) {
  const { passwordHash, ...safe } = c;
  return safe;
}

function computeProfileCompletion(c) {
  const checks = [
    Boolean(c.fullName),
    Boolean(c.mobile),
    Boolean(c.location),
    Boolean(c.headline || c.currentDesignation),
    Boolean(c.summary),
    Array.isArray(c.skills) && c.skills.length > 0,
    Array.isArray(c.education) && c.education.length > 0,
    Array.isArray(c.experience) && c.experience.length > 0,
    Boolean(c.preferredRoles),
    Boolean(c.expectedSalary),
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}

const app = express();
app.set(
  'trust proxy',
  process.env.TRUST_PROXY === 'false'
    ? false
    : Number(process.env.TRUST_PROXY) || true
);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "ws:", "wss:", "https:"],
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: { maxAge: 31536000, includeSubDomains: true },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);
app.use(compression({ threshold: 1024 }));
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : null;
app.use(
  cors({
    origin: allowedOrigins ? allowedOrigins : '*',
    credentials: Boolean(allowedOrigins),
  })
);
app.use(requestIdMiddleware);
app.use(payloadMonitorMiddleware);
app.use(requestTimeoutMiddleware());
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));
app.use('/api', globalApiRateLimit());
app.use('/api', sqlInjectionGuardMiddleware);
app.use('/api/candidate/login', createCategoryRateLimit('login'));
app.use('/api/company/login', createCategoryRateLimit('login'));
app.use('/api/super-admin/login', createCategoryRateLimit('login'));
app.use('/api/candidate/google-auth', createCategoryRateLimit('oauth'));
app.use('/api/company/google-auth', createCategoryRateLimit('oauth'));
app.use('/api/candidate/register', createCategoryRateLimit('signup'));
app.use('/api/company/register', createCategoryRateLimit('signup'));
app.use('/api/candidate/resend-verification', createCategoryRateLimit('otp_generate'));
app.use('/api/company/resend-verification', createCategoryRateLimit('otp_generate'));
app.use('/api/candidate/verify-email', createCategoryRateLimit('otp_verify'));
app.use('/api/company/verify-email', createCategoryRateLimit('otp_verify'));
app.use('/api/candidate/forgot-password', createCategoryRateLimit('password_reset'));
app.use('/api/candidate/reset-password', createCategoryRateLimit('password_reset'));
app.use('/api/company/forgot-password', createCategoryRateLimit('password_reset'));
app.use('/api/company/reset-password', createCategoryRateLimit('password_reset'));
app.use('/api/candidate/resumes/analyze', createCategoryRateLimit('upload'));
app.use('/api/company/communication/reports/generate', createCategoryRateLimit('report'));
app.use('/api/super-admin/backups', createCategoryRateLimit('report'));
app.use('/api/super-admin', createCategoryRateLimit('admin'));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Health check (liveness + readiness)
app.get('/api/health/live', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/health/ready', async (_req, res) => {
  try {
    const pg = await checkPostgresHealth();
    res.json({ status: 'ready', postgres: pg.connected });
  } catch {
    res.status(503).json({ status: 'not_ready' });
  }
});

app.get('/api/health', async (_req, res) => {
  const [pg, redis, mongo, es] = await Promise.all([
    checkPostgresHealth().catch((e) => ({ connected: false, error: e.message })),
    checkRedisHealth().catch((e) => ({ connected: false, error: e.message })),
    checkMongoHealth().catch((e) => ({ connected: false, error: e.message })),
    checkElasticsearchHealth().catch((e) => ({ connected: false, error: e.message })),
  ]);
  const supabase = checkSupabaseHealth();
  res.json({
    status: 'ok',
    service: 'jobnest-portal-api',
    databases: {
      postgres: pg,
      redis,
      mongodb: mongo,
      elasticsearch: es,
      supabase,
    },
  });
});

// Serve uploaded advertisement images
app.use('/uploads/ads', express.static(path.join(__dirname, 'uploads', 'ads')));

// PUBLIC POPUP & PLACEMENT ADVERTISEMENTS (managed by Super Admin)
app.get('/api/advertisements/eligible', (req, res) => {
  const placement = String(req.query.placement || 'Landing Page Flash Popup');
  const db = readDb();
  const changed = syncAdvertisementStatuses(db);
  if (changed) writeDb(db);
  const eligible = getEligibleAdvertisements(db, placement);
  res.json({
    ad: eligible[0] || null,
    ads: eligible,
    settings: db.advertisementSettings || { enabled: true, popupDelayMs: 700 },
  });
});

app.get('/api/advertisements/popup', (_req, res) => {
  const db = readDb();
  const changed = syncAdvertisementStatuses(db);
  if (changed) writeDb(db);
  const eligible = getEligibleAdvertisements(db, 'Landing Page Flash Popup');
  res.json({
    ad: eligible[0] || null,
    settings: db.advertisementSettings || { enabled: true, popupDelayMs: 700 },
  });
});

app.post('/api/advertisements/:id/impression', (req, res) => {
  const db = readDb();
  ensureAdvertisementCollections(db);
  const ad = db.advertisements.find((a) => a.id === req.params.id);
  if (ad) {
    ad.impressions = (ad.impressions || 0) + 1;
    writeDb(db);
  }
  res.json({ ok: true });
});

app.post('/api/advertisements/:id/click', (req, res) => {
  const db = readDb();
  ensureAdvertisementCollections(db);
  const ad = db.advertisements.find((a) => a.id === req.params.id);
  if (ad) {
    ad.clicks = (ad.clicks || 0) + 1;
    const visitorId = String(req.body?.visitorId || req.ip || 'anon').slice(0, 64);
    if (!Array.isArray(ad.clickVisitors)) ad.clickVisitors = [];
    if (!ad.clickVisitors.includes(visitorId)) {
      if (ad.clickVisitors.length < 5000) ad.clickVisitors.push(visitorId);
      ad.uniqueClicks = (ad.uniqueClicks || 0) + 1;
    }
    writeDb(db);
  }
  res.json({ ok: true });
});

// 1. REGISTER
app.post('/api/candidate/register', (req, res) => {
  const { fullName, email, mobile, password, location, experienceLevel, careerInterest } = req.body;
  if (!fullName || !email || !mobile || !password) {
    return res.status(400).json({ error: 'Full name, email, mobile number, and password are required.' });
  }
  const emailLower = String(email).trim().toLowerCase();
  const db = readDb();

  if (db.candidates.some((c) => c.email === emailLower)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  if (db.candidates.some((c) => c.mobile === String(mobile).trim())) {
    return res.status(409).json({ error: 'An account with this mobile number already exists.' });
  }

  const candidateId = `cand-${crypto.randomUUID()}`;
  const verifyTokenStr = crypto.randomBytes(24).toString('hex');

  const newCandidate = {
    id: candidateId,
    role: 'candidate',
    fullName: String(fullName).trim(),
    email: emailLower,
    mobile: String(mobile).trim(),
    passwordHash: hashPassword(password),
    emailVerified: false,
    onboardingCompleted: false,
    location: location || '',
    experienceLevel: experienceLevel || '',
    careerInterest: careerInterest || '',
    highestEducation: '',
    totalExperience: '',
    currentDesignation: '',
    headline: '',
    summary: '',
    photoUrl: '',
    skills: [],
    education: [],
    experience: [],
    certifications: [],
    projects: [],
    languages: ['English'],
    preferredRoles: '',
    preferredLocations: '',
    preferredEmploymentType: 'Full-time',
    expectedSalary: '',
    noticePeriod: 'Immediate',
    profileVisibility: 'Public',
    privacySettings: { showEmail: false, showMobile: false, allowRecruiterMessages: true },
    notificationPreferences: { jobAlerts: true, applicationUpdates: true, interviewReminders: true },
    subscription: { plan: 'Free', status: 'Active', renewals: [] },
    referralCode: `JN-${candidateId.slice(-6).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };

  db.candidates.push(newCandidate);
  db.verifyTokens.push({
    token: verifyTokenStr,
    candidateId,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
  db.notifications.push({
    id: `notif-${crypto.randomUUID()}`,
    candidateId,
    title: 'Welcome to JobNest!',
    message: 'Complete your profile to unlock personalized job matches.',
    read: false,
    createdAt: new Date().toISOString(),
  });

  writeDb(db);

  res.status(201).json({
    message: 'Account created successfully. Please verify your email.',
    ...(process.env.NODE_ENV !== 'production' ? { verificationToken: verifyTokenStr } : {}),
    candidate: sanitizeCandidate(newCandidate),
  });
});

// 2. VERIFY EMAIL
app.post('/api/candidate/verify-email', (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Verification token is required.' });
  const db = readDb();
  const recordIdx = db.verifyTokens.findIndex((t) => t.token === token);
  if (recordIdx === -1) {
    return res.status(400).json({ error: 'Invalid or already used verification link.' });
  }
  const record = db.verifyTokens[recordIdx];
  if (Date.now() > record.expiresAt) {
    return res.status(400).json({ error: 'Verification link has expired. Please request a new one.' });
  }
  const candidate = db.candidates.find((c) => c.id === record.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });

  candidate.emailVerified = true;
  db.verifyTokens.splice(recordIdx, 1);
  writeDb(db);

  const authToken = signToken({ id: candidate.id, role: 'candidate' });
  res.json({
    message: 'Email verified successfully.',
    token: authToken,
    candidate: sanitizeCandidate(candidate),
  });
});

// 3. RESEND VERIFICATION
app.post('/api/candidate/resend-verification', (req, res) => {
  const { email } = req.body;
  const db = readDb();
  const candidate = db.candidates.find((c) => c.email === String(email || '').trim().toLowerCase());
  if (!candidate) {
    return res.json({ message: 'If an unverified account exists, a new verification link has been generated.' });
  }
  const newToken = crypto.randomBytes(24).toString('hex');
  db.verifyTokens.push({
    token: newToken,
    candidateId: candidate.id,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
  writeDb(db);
  res.json({
    message: 'Verification link regenerated.',
    ...(process.env.NODE_ENV !== 'production' ? { verificationToken: newToken } : {}),
  });
});

// 4. LOGIN
app.post('/api/candidate/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const db = readDb();
  const candidate = db.candidates.find((c) => c.email === String(email).trim().toLowerCase());
  if (!candidate || !verifyPassword(password, candidate.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (!candidate.emailVerified) {
    return res.status(403).json({
      error: 'Please verify your email address before logging in.',
      needsVerification: true,
      email: candidate.email,
    });
  }
  const token = signToken({ id: candidate.id, role: 'candidate' });
  res.json({
    token,
    candidate: {
      ...sanitizeCandidate(candidate),
      profileCompletion: computeProfileCompletion(candidate),
    },
  });
});

// 4B. GOOGLE SIGN-IN (Requires GOOGLE_CLIENT_ID env var)
app.post('/api/candidate/google-auth', async (req, res) => {
  const { credential } = req.body || {};
  const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  if (!googleClientId) {
    return res.status(503).json({
      error: 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID to your server .env file.',
    });
  }
  if (!credential) {
    return res.status(400).json({ error: 'Google credential token is required.' });
  }
  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    const payload = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !payload.email) {
      return res.status(401).json({ error: 'Invalid or expired Google token.' });
    }
    if (payload.aud !== googleClientId) {
      return res.status(401).json({ error: 'Google token audience mismatch.' });
    }
    if (String(payload.email_verified) !== 'true') {
      return res.status(403).json({ error: 'Your Google email address is not verified.' });
    }

    const email = String(payload.email).trim().toLowerCase();
    const db = readDb();
    let candidate = db.candidates.find((c) => c.email === email);
    if (!candidate) {
      candidate = {
        id: `cand-${crypto.randomUUID()}`,
        fullName: payload.name || email.split('@')[0],
        email,
        mobile: '',
        passwordHash: '',
        authProvider: 'google',
        avatarUrl: payload.picture || '',
        emailVerified: true,
        onboardingCompleted: false,
        skills: [],
        location: '',
        experienceLevel: '',
        careerInterest: '',
        createdAt: new Date().toISOString(),
        registeredAt: new Date().toISOString(),
        profileUpdatedAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      };
      db.candidates.push(candidate);
      writeDb(db);
    } else if (!candidate.emailVerified) {
      candidate.emailVerified = true;
      if (!candidate.avatarUrl && payload.picture) candidate.avatarUrl = payload.picture;
      candidate.lastActiveAt = new Date().toISOString();
      writeDb(db);
    } else {
      candidate.lastActiveAt = new Date().toISOString();
      writeDb(db);
    }

    const token = signToken({ id: candidate.id, role: 'candidate' });
    res.json({
      token,
      candidate: {
        ...sanitizeCandidate(candidate),
        profileCompletion: computeProfileCompletion(candidate),
      },
    });
  } catch (err) {
    console.error('Google auth verification error:', err);
    res.status(502).json({ error: 'Could not verify Google sign-in right now.' });
  }
});

// 5. FORGOT PASSWORD
app.post('/api/candidate/forgot-password', (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required.' });
  const db = readDb();
  const candidate = db.candidates.find((c) => c.email === String(email).trim().toLowerCase());
  let resetToken = null;
  if (candidate) {
    resetToken = crypto.randomBytes(24).toString('hex');
    db.resetTokens.push({
      token: resetToken,
      candidateId: candidate.id,
      expiresAt: Date.now() + 30 * 60 * 1000,
    });
    writeDb(db);
  }
  // Never reveal whether email exists
  res.json({
    message: 'If an account with that email exists, a password reset link has been sent.',
    ...(resetToken && process.env.NODE_ENV !== 'production' ? { devResetToken: resetToken } : {}),
  });
});

// 6. RESET PASSWORD
app.post('/api/candidate/reset-password', (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'Reset token and new password are required.' });
  }
  const db = readDb();
  const idx = db.resetTokens.findIndex((t) => t.token === token);
  if (idx === -1) {
    return res.status(400).json({ error: 'Invalid or already used reset token.' });
  }
  const record = db.resetTokens[idx];
  if (Date.now() > record.expiresAt) {
    db.resetTokens.splice(idx, 1);
    writeDb(db);
    return res.status(400).json({ error: 'Reset token has expired.' });
  }
  const candidate = db.candidates.find((c) => c.id === record.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Account not found.' });

  candidate.passwordHash = hashPassword(newPassword);
  db.resetTokens.splice(idx, 1);
  writeDb(db);
  res.json({ message: 'Password updated successfully. You can now log in.' });
});

// 7. CURRENT CANDIDATE & PROFILE
app.get('/api/candidate/me', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const candidate = db.candidates.find((c) => c.id === req.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });
  res.json({
    candidate: {
      ...sanitizeCandidate(candidate),
      profileCompletion: computeProfileCompletion(candidate),
    },
  });
});

app.get('/api/candidate/profile/history', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const all = (db.profileUpdateHistory || [])
    .filter((h) => h.candidateId === req.candidateId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const total = all.length;
  const history = all.slice((page - 1) * limit, page * limit);
  res.json({
    history,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

app.put('/api/candidate/profile', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const candidate = db.candidates.find((c) => c.id === req.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });

  const allowedFields = [
    'fullName', 'mobile', 'location', 'dateOfBirth', 'address', 'emergencyContact',
    'guardianName', 'guardianPhone', 'institution', 'course', 'branch', 'semester',
    'rollNumber', 'cgpa', 'githubUrl', 'linkedinUrl', 'portfolioUrl',
    'highestEducation', 'totalExperience', 'currentDesignation', 'headline', 'summary',
    'photoUrl', 'bannerUrl', 'skills', 'education', 'experience', 'certifications',
    'projects', 'languages', 'internships', 'awards', 'achievements',
    'preferredRoles', 'preferredLocations', 'preferredEmploymentType',
    'expectedSalary', 'noticePeriod', 'onboardingCompleted', 'profileVisibility',
  ];

  if (req.body.fullName !== undefined && !String(req.body.fullName).trim()) {
    return res.status(400).json({ error: 'Full name cannot be empty.' });
  }
  if (req.body.mobile !== undefined && String(req.body.mobile).trim()) {
    const digits = String(req.body.mobile).replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (7-15 digits).' });
    }
  }
  if (req.body.cgpa !== undefined && req.body.cgpa !== '' && req.body.cgpa !== null) {
    const cgpaNum = Number(req.body.cgpa);
    if (Number.isNaN(cgpaNum) || cgpaNum < 0 || cgpaNum > 100) {
      return res.status(400).json({ error: 'CGPA / Percentage must be between 0 and 100.' });
    }
  }

  const changedFields = [];
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      const prevVal = JSON.stringify(candidate[field] ?? null);
      const nextVal = JSON.stringify(req.body[field] ?? null);
      if (prevVal !== nextVal) {
        changedFields.push(field);
      }
      candidate[field] = req.body[field];
    }
  }
  candidate.updatedAt = new Date().toISOString();

  db.profileUpdateHistory ||= [];
  let historyEntry = null;
  if (changedFields.length > 0) {
    historyEntry = {
      id: `puh-${crypto.randomUUID()}`,
      candidateId: req.candidateId,
      changedFields,
      summary: `Updated ${changedFields.slice(0, 4).join(', ')}${changedFields.length > 4 ? ` (+${changedFields.length - 4} more)` : ''}`,
      source: req.body._updateSource || 'manual',
      createdAt: candidate.updatedAt,
    };
    db.profileUpdateHistory.push(historyEntry);
  }

  // Synchronize permitted personal info to candidate's applications
  (db.applications || []).forEach((a) => {
    if (a.candidateId === req.candidateId) {
      if (req.body.fullName) a.candidateName = req.body.fullName;
      if (req.body.location) a.location = req.body.location;
      if (req.body.skills) a.skills = req.body.skills;
    }
  });
  writeDb(db);

  res.json({
    candidate: {
      ...sanitizeCandidate(candidate),
      profileCompletion: computeProfileCompletion(candidate),
    },
  });
});

app.get('/api/candidate/profile/history', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const all = (db.profileUpdateHistory || [])
    .filter((h) => h.candidateId === req.candidateId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const total = all.length;
  const history = all.slice((page - 1) * limit, page * limit);
  res.json({
    history,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});

// 8. DASHBOARD SUMMARY
app.get('/api/candidate/dashboard', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const candidate = db.candidates.find((c) => c.id === req.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });

  const myApps = db.applications.filter((a) => a.candidateId === req.candidateId);
  const mySaved = db.savedJobs.filter((s) => s.candidateId === req.candidateId);
  const myNotifs = db.notifications.filter((n) => n.candidateId === req.candidateId);

  const statusSummary = {
    'Under Review': myApps.filter((a) => a.status === 'Under Review').length,
    Shortlisted: myApps.filter((a) => a.status === 'Shortlisted').length,
    Interview: myApps.filter((a) => a.status === 'Interview').length,
    Selected: myApps.filter((a) => a.status === 'Selected').length,
  };

  res.json({
    profileCompletion: computeProfileCompletion(candidate),
    totalApplications: myApps.length,
    savedJobsCount: mySaved.length,
    upcomingInterviewsCount: myApps.filter((a) => a.status === 'Interview').length,
    statusSummary,
    recommendedJobs: db.jobs.slice(0, 3),
    recentApplications: myApps.slice(-4).reverse(),
    unreadNotifications: myNotifs.filter((n) => !n.read).length,
  });
});

// 9. RESUMES & REAL KEYWORD ATS ANALYSIS
app.get('/api/candidate/resumes', requireCandidateAuth, (req, res) => {
  const db = readDb();
  res.json({ resumes: db.resumes.filter((r) => r.candidateId === req.candidateId) });
});

app.post('/api/candidate/resumes', requireCandidateAuth, (req, res) => {
  const { fileName, fileSize, fileType, contentText, templateName } = req.body;
  if (!fileName) return res.status(400).json({ error: 'Resume file name is required.' });
  const db = readDb();
  const newResume = {
    id: `res-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    fileName,
    fileSize: fileSize || '120 KB',
    fileType: fileType || 'application/pdf',
    contentText: contentText || '',
    templateName: templateName || 'Uploaded',
    uploadedAt: new Date().toISOString(),
  };
  db.resumes.push(newResume);
  writeDb(db);
  res.status(201).json({ resume: newResume });
});

app.delete('/api/candidate/resumes/:id', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const idx = db.resumes.findIndex((r) => r.id === req.params.id && r.candidateId === req.candidateId);
  if (idx === -1) return res.status(404).json({ error: 'Resume not found.' });
  db.resumes.splice(idx, 1);
  writeDb(db);
  res.json({ message: 'Resume deleted.' });
});

const RESUME_UPLOAD_DIR = path.join(__dirname, 'data', 'resumes');

function buildInitialStages() {
  return [
    { key: 'validation', label: 'File Validation', status: 'pending', detail: 'Waiting for file' },
    { key: 'reading', label: 'Document Reading', status: 'pending', detail: 'Pending' },
    { key: 'ocr', label: 'OCR Processing', status: 'pending', detail: 'Pending' },
    { key: 'parsing', label: 'Resume Parsing', status: 'pending', detail: 'Pending' },
    { key: 'structure', label: 'Resume Structure Analysis', status: 'pending', detail: 'Pending' },
    { key: 'prep', label: 'ATS Analysis Preparation', status: 'pending', detail: 'Pending' },
  ];
}

function updateJobStage(stages, key, status, detail) {
  return stages.map((s) => (s.key === key ? { ...s, status, detail } : s));
}

function buildAtsPreparation(extractedText, resumeInfo, resumeQuality) {
  const prep = analyzeAtsMatch({
    resumeText: extractedText,
    jobDescription: '',
    parsedResumeOverride: resumeInfo,
  });
  return {
    ready: true,
    mode: 'general_readiness',
    detectedSkillsCount: resumeInfo?.skills?.all?.length || 0,
    detectedSkills: resumeInfo?.skills?.all || [],
    sectionCompletenessPct: resumeQuality?.sectionCompletenessPct ?? 0,
    missingSections: resumeQuality?.missingSections || [],
    recommendations: prep?.recommendations || [],
    readinessScore: prep?.overallScore ?? resumeQuality?.structureScore ?? 0,
  };
}

async function executeResumePipeline({ jobId, candidateId, fileName, buffer }) {
  const persistJob = (updater) => {
    const db = readDb();
    db.resumeProcessingJobs ||= [];
    const idx = db.resumeProcessingJobs.findIndex((j) => j.id === jobId && j.candidateId === candidateId);
    if (idx !== -1) {
      db.resumeProcessingJobs[idx] = updater(db.resumeProcessingJobs[idx]);
      writeDb(db);
      return db.resumeProcessingJobs[idx];
    }
    return null;
  };

  try {
    persistJob((j) => ({
      ...j,
      status: 'processing',
      updatedAt: new Date().toISOString(),
      stages: updateJobStage(
        updateJobStage(j.stages, 'validation', 'completed', 'Format and size verified'),
        'reading',
        'processing',
        'Extracting text from document...'
      ),
    }));

    const extraction = await extractResumeDocument({ fileName, buffer });

    persistJob((j) => {
      let stages = updateJobStage(j.stages, 'reading', 'completed', `Extracted ${extraction.pageCount || 1} page(s)`);
      stages = extraction.usedOcr
        ? updateJobStage(stages, 'ocr', 'completed', `OCR processed ${extraction.ocrPagesProcessed || extraction.pageCount} page(s)`)
        : updateJobStage(stages, 'ocr', 'skipped', 'Selectable text found (OCR not needed)');
      stages = updateJobStage(stages, 'parsing', 'processing', 'Extracting candidate profile & skills...');
      return {
        ...j,
        docType: extraction.docType,
        pageCount: extraction.pageCount,
        usedOcr: extraction.usedOcr,
        ocrPagesProcessed: extraction.ocrPagesProcessed,
        warnings: extraction.warnings || [],
        extractedText: extraction.text,
        stages,
        updatedAt: new Date().toISOString(),
      };
    });

    const resumeInfo = parseResumeInformation(extraction.text);
    const resumeQuality = analyzeResumeStructure(extraction.text, resumeInfo);
    const atsPreparation = buildAtsPreparation(extraction.text, resumeInfo, resumeQuality);

    const finalJob = persistJob((j) => {
      let stages = updateJobStage(j.stages, 'parsing', 'completed', 'Identified personal, skills & education');
      stages = updateJobStage(
        stages,
        'structure',
        'completed',
        `Section completeness: ${resumeQuality?.sectionCompletenessPct ?? 0}%`
      );
      stages = updateJobStage(stages, 'prep', 'completed', 'Ready for ATS comparison');
      return {
        ...j,
        status: 'completed',
        error: '',
        resumeInfo,
        resumeQuality,
        atsPreparation,
        stages,
        updatedAt: new Date().toISOString(),
      };
    });

    return finalJob;
  } catch (err) {
    const errMsg = err?.message || 'Failed to extract resume document.';
    const isOcrError = errMsg.toLowerCase().includes('ocr') || errMsg.toLowerCase().includes('scanned');
    persistJob((j) => {
      let stages = j.stages;
      if (isOcrError) {
        stages = updateJobStage(stages, 'reading', 'completed', 'Scanned PDF detected');
        stages = updateJobStage(stages, 'ocr', 'failed', errMsg);
      } else {
        stages = updateJobStage(stages, 'reading', 'failed', errMsg);
        stages = updateJobStage(stages, 'ocr', 'failed', 'Stopped');
      }
      return {
        ...j,
        status: 'failed',
        error: errMsg,
        stages,
        updatedAt: new Date().toISOString(),
      };
    });
    throw err;
  }
}

app.get('/api/candidate/resumes/current', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const jobs = (db.resumeProcessingJobs || [])
    .filter((j) => j.candidateId === req.candidateId)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
  res.json({ job: jobs[0] || null });
});

app.post('/api/candidate/resumes/upload-extract', requireCandidateAuth, async (req, res) => {
  try {
    const { fileName, fileBase64 } = req.body || {};
    if (!fileName || !fileBase64) {
      return res.status(400).json({ error: 'File name and file content are required.' });
    }
    const safeOriginalName = path.basename(String(fileName));
    const ext = path.extname(safeOriginalName).toLowerCase();
    const rawBase64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(rawBase64, 'base64');

    const userDir = path.join(RESUME_UPLOAD_DIR, req.candidateId);
    fs.mkdirSync(userDir, { recursive: true });
    const storedFileName = `${crypto.randomUUID()}${ext || '.bin'}`;
    fs.writeFileSync(path.join(userDir, storedFileName), buffer);

    const now = new Date().toISOString();
    const jobId = `rjob-${crypto.randomUUID()}`;
    const db = readDb();
    db.resumeProcessingJobs ||= [];
    db.resumeProcessingJobs.push({
      id: jobId,
      candidateId: req.candidateId,
      fileName: safeOriginalName,
      storedFileName,
      fileSizeBytes: buffer.length,
      ext,
      status: 'queued',
      error: '',
      stages: buildInitialStages(),
      createdAt: now,
      updatedAt: now,
    });
    writeDb(db);

    const completedJob = await executeResumePipeline({
      jobId,
      candidateId: req.candidateId,
      fileName: safeOriginalName,
      buffer,
    });

    res.json({
      jobId: completedJob.id,
      fileName: completedJob.fileName,
      fileSizeBytes: completedJob.fileSizeBytes,
      docType: completedJob.docType,
      pageCount: completedJob.pageCount,
      usedOcr: completedJob.usedOcr,
      ocrPagesProcessed: completedJob.ocrPagesProcessed,
      warnings: completedJob.warnings,
      extractedText: completedJob.extractedText,
      resumeInfo: completedJob.resumeInfo,
      resumeQuality: completedJob.resumeQuality,
      atsPreparation: completedJob.atsPreparation,
      stages: completedJob.stages,
      status: completedJob.status,
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Failed to extract resume document.' });
  }
});

app.post('/api/candidate/resumes/:jobId/retry', requireCandidateAuth, async (req, res) => {
  try {
    const db = readDb();
    const job = (db.resumeProcessingJobs || []).find(
      (j) => j.id === req.params.jobId && j.candidateId === req.candidateId
    );
    if (!job) {
      return res.status(404).json({ error: 'Resume processing job not found.' });
    }
    const filePath = path.join(RESUME_UPLOAD_DIR, req.candidateId, path.basename(job.storedFileName || ''));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Stored resume file not found. Please upload the resume again.' });
    }
    const buffer = fs.readFileSync(filePath);
    const completedJob = await executeResumePipeline({
      jobId: job.id,
      candidateId: req.candidateId,
      fileName: job.fileName,
      buffer,
    });
    res.json({
      jobId: completedJob.id,
      fileName: completedJob.fileName,
      fileSizeBytes: completedJob.fileSizeBytes,
      docType: completedJob.docType,
      pageCount: completedJob.pageCount,
      usedOcr: completedJob.usedOcr,
      ocrPagesProcessed: completedJob.ocrPagesProcessed,
      warnings: completedJob.warnings,
      extractedText: completedJob.extractedText,
      resumeInfo: completedJob.resumeInfo,
      resumeQuality: completedJob.resumeQuality,
      atsPreparation: completedJob.atsPreparation,
      stages: completedJob.stages,
      status: completedJob.status,
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Retry failed.' });
  }
});

app.delete('/api/candidate/resumes/:jobId', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.resumeProcessingJobs ||= [];
  const idx = db.resumeProcessingJobs.findIndex(
    (j) => j.id === req.params.jobId && j.candidateId === req.candidateId
  );
  if (idx === -1) {
    return res.status(404).json({ error: 'Resume processing job not found.' });
  }
  const [removed] = db.resumeProcessingJobs.splice(idx, 1);
  writeDb(db);
  if (removed?.storedFileName) {
    const filePath = path.join(RESUME_UPLOAD_DIR, req.candidateId, path.basename(removed.storedFileName));
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch { /* ignore cleanup error */ }
    }
  }
  res.json({ ok: true });
});

app.post('/api/candidate/resumes/:jobId/save-to-profile', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const job = (db.resumeProcessingJobs || []).find(
    (j) => j.id === req.params.jobId && j.candidateId === req.candidateId
  );
  if (!job) {
    return res.status(404).json({ error: 'Resume processing job not found.' });
  }
  const candidate = (db.candidates || []).find((c) => c.id === req.candidateId);
  if (!candidate) {
    return res.status(404).json({ error: 'Candidate profile not found.' });
  }
  const info = req.body?.resumeInfo || job.resumeInfo || {};
  if (info.personal) {
    if (info.personal.fullName) candidate.fullName = info.personal.fullName;
    if (info.personal.phone) candidate.mobile = info.personal.phone;
    if (info.personal.location) candidate.location = info.personal.location;
    if (info.personal.linkedinUrl) candidate.linkedinUrl = info.personal.linkedinUrl;
    if (info.personal.githubUrl) candidate.githubUrl = info.personal.githubUrl;
    if (info.personal.portfolioUrl) candidate.portfolioUrl = info.personal.portfolioUrl;
    if (info.personal.summary) candidate.summary = info.personal.summary;
  }
  if (Array.isArray(info.skills?.all) && info.skills.all.length > 0) {
    candidate.skills = Array.from(new Set([...(candidate.skills || []), ...info.skills.all]));
  }
  if (Array.isArray(info.education) && info.education.length > 0) {
    candidate.education = info.education;
  }
  if (Array.isArray(info.experience) && info.experience.length > 0) {
    candidate.experience = info.experience;
  }
  candidate.updatedAt = new Date().toISOString();
  writeDb(db);
  res.json({ ok: true, candidate });
});

app.post('/api/candidate/resumes/analyze', requireCandidateAuth, (req, res) => {
  try {
    const { resumeText = '', jobDescription = '', parsedResumeOverride = null } = req.body || {};
    const result = analyzeAtsMatch({ resumeText, jobDescription, parsedResumeOverride });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'ATS analysis failed.' });
  }
});

// 9B. PUBLIC LIVE JOBS (No auth required)
app.get('/api/jobs', (req, res) => {
  const db = readDb();
  const companiesMap = new Map(
    (db.companies || []).map((c) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        industry: c.industry || '',
        logoUrl: c.logoUrl || c.logo || '',
        verified: Boolean(c.verified || c.isVerified || c.verificationStatus === 'Approved'),
      },
    ])
  );

  const jobs = (db.jobs || [])
    .filter((j) => !j.status || ['Active', 'Open', 'Published'].includes(j.status))
    .map((j) => {
      const comp = companiesMap.get(j.companyId) || null;
      return {
        ...j,
        companyLogo: j.companyLogo || comp?.logoUrl || '',
        industry: j.industry || comp?.industry || '',
        companyVerified: Boolean(comp?.verified),
      };
    });

  res.json({ jobs, companies: Array.from(companiesMap.values()) });
});

app.get('/api/jobs/:jobId', (req, res) => {
  const db = readDb();
  const job = (db.jobs || []).find((j) => j.id === req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found.' });
  const comp = (db.companies || []).find((c) => c.id === job.companyId) || null;
  const similarJobs = (db.jobs || [])
    .filter(
      (j) =>
        j.id !== job.id &&
        (!j.status || ['Active', 'Open', 'Published'].includes(j.status))
    )
    .slice(0, 6);
  res.json({
    job: {
      ...job,
      companyLogo: job.companyLogo || comp?.logoUrl || '',
      industry: job.industry || comp?.industry || '',
    },
    company: comp
      ? {
          id: comp.id,
          name: comp.name,
          industry: comp.industry || '',
          logoUrl: comp.logoUrl || comp.logo || '',
          location: comp.location || comp.headquarters || '',
          website: comp.website || '',
          description: comp.description || '',
          verified: Boolean(comp.verified || comp.isVerified || comp.verificationStatus === 'Approved'),
        }
      : null,
    similarJobs,
  });
});

// 10. JOBS & SAVED JOBS
app.get('/api/candidate/jobs', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const mySaved = db.savedJobs.filter((s) => s.candidateId === req.candidateId);
  const savedMap = new Map(mySaved.map((s) => [s.jobId, s.savedAt]));
  const appliedIds = new Set(db.applications.filter((a) => a.candidateId === req.candidateId).map((a) => a.jobId));

  const jobs = db.jobs.map((j) => ({
    ...j,
    isSaved: savedMap.has(j.id),
    savedAt: savedMap.get(j.id) || null,
    isApplied: appliedIds.has(j.id),
  }));
  res.json({ jobs, savedJobIds: Array.from(savedMap.keys()) });
});

app.post('/api/candidate/saved-jobs/:jobId', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const jobExists = db.jobs.some((j) => j.id === req.params.jobId);
  if (!jobExists) {
    return res.status(404).json({ error: 'Job not found.' });
  }
  const existsIdx = db.savedJobs.findIndex((s) => s.candidateId === req.candidateId && s.jobId === req.params.jobId);
  if (existsIdx !== -1) {
    db.savedJobs.splice(existsIdx, 1);
    writeDb(db);
    const savedJobIds = db.savedJobs.filter((s) => s.candidateId === req.candidateId).map((s) => s.jobId);
    return res.json({ saved: false, savedJobIds });
  }
  db.savedJobs.push({
    id: `save-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    jobId: req.params.jobId,
    savedAt: new Date().toISOString(),
  });
  writeDb(db);
  const savedJobIds = db.savedJobs.filter((s) => s.candidateId === req.candidateId).map((s) => s.jobId);
  res.json({ saved: true, savedJobIds });
});

// 11. APPLICATIONS
// Application Drafts (per candidate + job)
app.get('/api/candidate/application-drafts/:jobId', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const drafts = Array.isArray(db.applicationDrafts) ? db.applicationDrafts : [];
  const draft = drafts.find(
    (d) => d.candidateId === req.candidateId && d.jobId === req.params.jobId
  );
  res.json({ draft: draft || null });
});

app.put('/api/candidate/application-drafts/:jobId', requireCandidateAuth, (req, res) => {
  const db = readDb();
  if (!Array.isArray(db.applicationDrafts)) db.applicationDrafts = [];
  const now = new Date().toISOString();
  const payload = req.body || {};
  const idx = db.applicationDrafts.findIndex(
    (d) => d.candidateId === req.candidateId && d.jobId === req.params.jobId
  );
  const record = {
    candidateId: req.candidateId,
    jobId: req.params.jobId,
    step: Number(payload.step) || 1,
    personalInfo: payload.personalInfo || null,
    education: Array.isArray(payload.education) ? payload.education : [],
    professionalInfo: payload.professionalInfo || null,
    resumeId: payload.resumeId || '',
    coverLetter: payload.coverLetter || '',
    documents: payload.documents || {},
    answers: payload.answers || {},
    updatedAt: now,
  };
  if (idx >= 0) {
    db.applicationDrafts[idx] = record;
  } else {
    db.applicationDrafts.push(record);
  }
  writeDb(db);
  res.json({ draft: record });
});

app.delete('/api/candidate/application-drafts/:jobId', requireCandidateAuth, (req, res) => {
  const db = readDb();
  if (Array.isArray(db.applicationDrafts)) {
    db.applicationDrafts = db.applicationDrafts.filter(
      (d) => !(d.candidateId === req.candidateId && d.jobId === req.params.jobId)
    );
    writeDb(db);
  }
  res.json({ deleted: true });
});

app.get('/api/candidate/applications', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const apps = db.applications.filter((a) => a.candidateId === req.candidateId);
  res.json({ applications: apps.reverse() });
});

app.post('/api/candidate/applications', requireCandidateAuth, (req, res) => {
  const {
    jobId,
    personalInfo,
    education,
    professionalInfo,
    resumeId,
    coverLetter,
    answers,
  } = req.body || {};

  if (!jobId) {
    return res.status(400).json({ error: 'Job ID is required.' });
  }
  if (!personalInfo || !String(personalInfo.fullName || '').trim() || !String(personalInfo.email || '').trim()) {
    return res.status(400).json({ error: 'Full name and email address are required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personalInfo.email).trim())) {
    return res.status(400).json({ error: 'Invalid email address format.' });
  }
  if (!String(personalInfo.phone || '').trim() || !String(personalInfo.location || '').trim()) {
    return res.status(400).json({ error: 'Mobile number and current location are required.' });
  }
  if (!Array.isArray(education) || education.length === 0 || !String(education[0]?.qualification || '').trim() || !String(education[0]?.institution || '').trim()) {
    return res.status(400).json({ error: 'Education qualification and institution are required.' });
  }
  if (!professionalInfo || !String(professionalInfo.skills || '').trim()) {
    return res.status(400).json({ error: 'Key skills are required.' });
  }

  const db = readDb();
  const job = db.jobs.find((j) => j.id === jobId);
  if (!job) return res.status(404).json({ error: 'Job not found.' });
  if (job.status && ['Closed', 'Expired', 'Draft'].includes(job.status)) {
    return res.status(400).json({ error: 'This job is no longer accepting applications.' });
  }

  const duplicate = db.applications.find(
    (a) => a.candidateId === req.candidateId && a.jobId === jobId && a.status !== 'Withdrawn'
  );
  if (duplicate) {
    return res.status(409).json({ error: 'You have already applied to this job.' });
  }

  const companyObj =
    (db.companies || []).find((c) => c.id === job.companyId || c.name === job.company) || null;
  const companyId = job.companyId || companyObj?.id || null;
  const now = new Date().toISOString();
  const referenceNumber = `APP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const newApp = {
    id: `app-${crypto.randomUUID()}`,
    referenceNumber,
    candidateId: req.candidateId,
    jobId: job.id,
    companyId,
    jobTitle: job.title,
    company: job.company,
    location: job.location,
    personalInfo: personalInfo || null,
    education: Array.isArray(education) ? education : [],
    professionalInfo: professionalInfo || null,
    resumeId: resumeId || null,
    coverLetter: coverLetter ? String(coverLetter).slice(0, 5000) : '',
    answers: Array.isArray(answers) ? answers : [],
    status: 'Submitted',
    appliedAt: now,
    updatedAt: now,
    timeline: [
      { stage: 'Submitted', date: now, completed: true },
    ],
  };

  db.applications.push(newApp);

  // Remove any saved draft for this candidate + job
  if (Array.isArray(db.applicationDrafts)) {
    db.applicationDrafts = db.applicationDrafts.filter(
      (d) => !(d.candidateId === req.candidateId && d.jobId === job.id)
    );
  }

  // Candidate notification
  if (Array.isArray(db.notifications)) {
    db.notifications.push({
      id: `notif-${crypto.randomUUID()}`,
      candidateId: req.candidateId,
      title: 'Application Submitted',
      message: `Your application for ${job.title} at ${job.company} (Ref: ${referenceNumber}) has been submitted.`,
      read: false,
      createdAt: now,
    });
  }

  // Employer / Company notification
  if (companyId) {
    if (!Array.isArray(db.companyNotifications)) db.companyNotifications = [];
    db.companyNotifications.push({
      id: `cnotif-${crypto.randomUUID()}`,
      companyId,
      title: 'New Job Application',
      message: `${personalInfo?.fullName || 'A candidate'} applied for ${job.title} (Ref: ${referenceNumber}).`,
      read: false,
      createdAt: now,
    });
  }
  db.notifications.push({
    id: `notif-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    title: 'Application Submitted',
    message: `Your application for ${job.title} at ${job.company} has been received.`,
    read: false,
    createdAt: new Date().toISOString(),
  });
  writeDb(db);
  res.status(201).json({ application: newApp });
});

app.post('/api/candidate/applications/:id/withdraw', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const appRecord = db.applications.find((a) => a.id === req.params.id && a.candidateId === req.candidateId);
  if (!appRecord) return res.status(404).json({ error: 'Application not found.' });
  appRecord.status = 'Withdrawn';
  appRecord.timeline.push({ stage: 'Withdrawn by Candidate', date: new Date().toISOString(), completed: true });
  writeDb(db);
  res.json({ application: appRecord });
});

// 12. COMPANIES
app.get('/api/candidate/companies', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const followed = new Set(db.followedCompanies.filter((f) => f.candidateId === req.candidateId).map((f) => f.companyId));
  const companies = db.companies.map((c) => ({
    ...c,
    isFollowed: followed.has(c.id),
    openJobsCount: db.jobs.filter((j) => j.companyId === c.id).length,
    jobs: db.jobs.filter((j) => j.companyId === c.id),
  }));
  res.json({ companies });
});

app.post('/api/candidate/companies/:id/toggle-follow', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const idx = db.followedCompanies.findIndex((f) => f.candidateId === req.candidateId && f.companyId === req.params.id);
  if (idx !== -1) {
    db.followedCompanies.splice(idx, 1);
    writeDb(db);
    return res.json({ followed: false });
  }
  db.followedCompanies.push({
    id: `follow-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    companyId: req.params.id,
    followedAt: new Date().toISOString(),
  });
  writeDb(db);
  res.json({ followed: true });
});

// 13. INTERVIEWS & ASSESSMENTS
app.get('/api/candidate/interviews', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const interviewApps = db.applications.filter((a) => a.candidateId === req.candidateId && a.status === 'Interview');
  res.json({
    upcomingInterviews: interviewApps,
    pastInterviews: [],
    assessments: [],
  });
});

// 14. CAREER DEVELOPMENT
app.get('/api/candidate/career', requireCandidateAuth, (_req, res) => {
  const db = readDb();
  res.json({
    courses: db.courses,
    salaryInsights: [
      { role: 'Frontend Engineer', range: '₹12L - ₹28L', demand: 'High' },
      { role: 'Full Stack Developer', range: '₹14L - ₹34L', demand: 'Very High' },
      { role: 'Data Analyst', range: '₹8L - ₹19L', demand: 'High' },
    ],
  });
});

// 15. COMMUNICATION
app.get('/api/candidate/communication', requireCandidateAuth, (req, res) => {
  const db = readDb();
  res.json({
    messages: db.messages.filter((m) => m.candidateId === req.candidateId),
    notifications: db.notifications.filter((n) => n.candidateId === req.candidateId).reverse(),
    jobAlerts: db.jobAlerts.filter((a) => a.candidateId === req.candidateId),
  });
});

app.post('/api/candidate/alerts', requireCandidateAuth, (req, res) => {
  const { keywords, location, frequency } = req.body;
  if (!keywords) return res.status(400).json({ error: 'Keywords are required for a job alert.' });
  const db = readDb();
  const alert = {
    id: `alert-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    keywords,
    location: location || 'Any',
    frequency: frequency || 'Daily',
    createdAt: new Date().toISOString(),
  };
  db.jobAlerts.push(alert);
  writeDb(db);
  res.status(201).json({ alert });
});

function normalizeNotificationRecord(n) {
  const isRead = Boolean(n.is_read ?? n.read);
  const category = n.category || (
    String(n.type || n.notification_type || '').toLowerCase().includes('interview') ? 'Interviews'
      : String(n.type || n.notification_type || '').toLowerCase().includes('app') ? 'Applications'
      : String(n.type || n.notification_type || '').toLowerCase().includes('job') ? 'Jobs'
      : String(n.type || n.notification_type || '').toLowerCase().includes('update') ? 'Updates'
      : 'System'
  );
  return {
    ...n,
    notification_id: n.notification_id || n.id,
    user_id: n.user_id || n.candidateId,
    notification_type: n.notification_type || n.type || 'system',
    category,
    reference_id: n.reference_id || n.referenceId || null,
    reference_type: n.reference_type || n.referenceType || null,
    is_read: isRead,
    read: isRead,
    created_at: n.created_at || n.createdAt || new Date().toISOString(),
    read_at: n.read_at || n.readAt || null,
  };
}

app.get('/api/candidate/notifications', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const allUserNotifs = db.notifications
    .filter((n) => (n.candidateId === req.candidateId || n.user_id === req.candidateId))
    .map(normalizeNotificationRecord)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const categoryCounts = {
    All: allUserNotifs.length,
    Jobs: allUserNotifs.filter((n) => n.category === 'Jobs').length,
    Applications: allUserNotifs.filter((n) => n.category === 'Applications').length,
    Interviews: allUserNotifs.filter((n) => n.category === 'Interviews').length,
    System: allUserNotifs.filter((n) => n.category === 'System').length,
    Updates: allUserNotifs.filter((n) => n.category === 'Updates').length,
  };
  const unreadCount = allUserNotifs.filter((n) => !n.is_read).length;

  const category = String(req.query.category || 'All');
  const q = String(req.query.q || '').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));

  let filtered = allUserNotifs;
  if (category && category !== 'All') {
    filtered = filtered.filter((n) => n.category === category);
  }
  if (q) {
    filtered = filtered.filter(
      (n) =>
        String(n.title || '').toLowerCase().includes(q) ||
        String(n.message || '').toLowerCase().includes(q) ||
        String(n.category || '').toLowerCase().includes(q)
    );
  }

  const total = filtered.length;
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  res.json({
    notifications: items,
    total,
    unreadCount,
    categoryCounts,
    page,
    hasMore: start + items.length < total,
  });
});

app.get('/api/candidate/notifications/unread-count', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const unreadCount = db.notifications
    .filter((n) => (n.candidateId === req.candidateId || n.user_id === req.candidateId) && !(n.is_read ?? n.read))
    .length;
  res.json({ unreadCount });
});

app.get('/api/candidate/notifications/:id', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const target = db.notifications.find(
    (n) => (n.id === req.params.id || n.notification_id === req.params.id) &&
      (n.candidateId === req.candidateId || n.user_id === req.candidateId)
  );
  if (!target) return res.status(404).json({ error: 'Notification not found.' });
  res.json({ notification: normalizeNotificationRecord(target) });
});

app.delete('/api/candidate/notifications', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const before = db.notifications.length;
  db.notifications = db.notifications.filter(
    (n) => !(n.candidateId === req.candidateId || n.user_id === req.candidateId)
  );
  const deletedCount = before - db.notifications.length;
  if (deletedCount > 0) writeDb(db);
  res.json({ message: 'All notifications cleared.', deletedCount, unreadCount: 0 });
});

app.post('/api/candidate/notifications/read', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const now = new Date().toISOString();
  db.notifications.forEach((n) => {
    if (n.candidateId === req.candidateId || n.user_id === req.candidateId) {
      n.read = true;
      n.is_read = true;
      if (!n.read_at) n.read_at = now;
    }
  });
  writeDb(db);
  res.json({ message: 'All notifications marked as read.', unreadCount: 0 });
});

app.post('/api/candidate/notifications/:id/read', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const target = db.notifications.find(
    (n) => (n.id === req.params.id || n.notification_id === req.params.id) &&
      (n.candidateId === req.candidateId || n.user_id === req.candidateId)
  );
  if (!target) return res.status(404).json({ error: 'Notification not found.' });
  target.read = true;
  target.is_read = true;
  target.read_at = target.read_at || new Date().toISOString();
  writeDb(db);
  const unreadCount = db.notifications.filter(
    (n) => (n.candidateId === req.candidateId || n.user_id === req.candidateId) && !(n.is_read ?? n.read)
  ).length;
  res.json({ notification: normalizeNotificationRecord(target), unreadCount });
});

app.delete('/api/candidate/notifications/:id', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.notifications ||= [];
  const idx = db.notifications.findIndex(
    (n) => (n.id === req.params.id || n.notification_id === req.params.id) &&
      (n.candidateId === req.candidateId || n.user_id === req.candidateId)
  );
  if (idx === -1) return res.status(404).json({ error: 'Notification not found.' });
  db.notifications.splice(idx, 1);
  writeDb(db);
  const unreadCount = db.notifications.filter(
    (n) => (n.candidateId === req.candidateId || n.user_id === req.candidateId) && !(n.is_read ?? n.read)
  ).length;
  res.json({ message: 'Notification deleted.', unreadCount });
});

// 16b. DAILY QUIZZES & STUDENT QUESTIONS (Connected to Super Admin)
app.get('/api/candidate/quizzes', requireCandidateAuth, (_req, res) => {
  const db = readDb();
  db.dailyQuizzes ||= [
    { id: 'quiz-1', title: 'Data Structures & Algorithms', tags: ['Problem Solving', 'Algorithms', 'Data Structures'], participants: '98.1k' },
    { id: 'quiz-2', title: 'Aptitude', tags: ['Quant', 'LRDI', 'VARC'], participants: '77.2k' },
    { id: 'quiz-3', title: 'SQL', tags: ['Queries', 'Joins', 'Databases'], participants: '54.6k' },
    { id: 'quiz-4', title: 'System Design', tags: ['Scalability', 'Caching', 'APIs'], participants: '42.3k' },
    { id: 'quiz-5', title: 'React & Frontend', tags: ['Hooks', 'State', 'Performance'], participants: '63.8k' },
    { id: 'quiz-6', title: 'Python & Backend', tags: ['OOP', 'APIs', 'Async'], participants: '49.5k' },
  ];
  db.studentQuestions ||= [];
  res.json({ quizzes: db.dailyQuizzes, questions: db.studentQuestions.slice(-10).reverse() });
});

app.get('/api/candidate/quizzes/history', requireCandidateAuth, (req, res) => {
  const db = readDb();
  db.quizHistory ||= [];
  const history = db.quizHistory
    .filter((item) => item.userId === req.candidateId)
    .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const totalPoints = history.reduce((sum, item) => sum + (Number(item.coinsEarned) || 0), 0);
  res.json({ history, totalPoints });
});

app.post('/api/candidate/quizzes/history', requireCandidateAuth, (req, res) => {
  const { quizTitle, score, totalQuestions, coinsEarned } = req.body;
  if (!quizTitle) {
    return res.status(400).json({ error: 'quizTitle is required.' });
  }
  const db = readDb();
  db.quizHistory ||= [];
  const entry = {
    id: `qh-${crypto.randomUUID()}`,
    userId: req.candidateId,
    quizTitle,
    score: Number(score) || 0,
    totalQuestions: Number(totalQuestions) || 0,
    coinsEarned: Number(coinsEarned) || 0,
    completedAt: new Date().toISOString(),
  };
  db.quizHistory.push(entry);
  writeDb(db);
  res.status(201).json({ entry });
});

app.post('/api/candidate/questions', requireCandidateAuth, (req, res) => {
  const { question, topic } = req.body;
  if (!question || !question.trim()) return res.status(400).json({ error: 'Question is required.' });
  const db = readDb();
  const cand = db.candidates.find((c) => c.id === req.candidateId);
  db.studentQuestions ||= [];
  const item = {
    id: `q-${crypto.randomUUID()}`,
    candidateId: req.candidateId,
    candidateName: cand?.fullName || 'Candidate',
    topic: topic || 'General',
    question: question.trim(),
    createdAt: new Date().toISOString(),
  };
  db.studentQuestions.push(item);
  writeDb(db);
  res.status(201).json({ question: item });
});

// 16. ACCOUNT & SUPPORT
app.put('/api/candidate/account/settings', requireCandidateAuth, (req, res) => {
  const db = readDb();
  const candidate = db.candidates.find((c) => c.id === req.candidateId);
  if (!candidate) return res.status(404).json({ error: 'Candidate not found.' });
  if (req.body.privacySettings) candidate.privacySettings = req.body.privacySettings;
  if (req.body.notificationPreferences) candidate.notificationPreferences = req.body.notificationPreferences;
  writeDb(db);
  res.json({ candidate: sanitizeCandidate(candidate) });
});

app.post('/api/candidate/account/change-password', requireCandidateAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'Current password and a new password (min 8 chars) are required.' });
  }
  const db = readDb();
  const candidate = db.candidates.find((c) => c.id === req.candidateId);
  if (!candidate || !verifyPassword(currentPassword, candidate.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  candidate.passwordHash = hashPassword(newPassword);
  writeDb(db);
  res.json({ message: 'Password changed successfully.' });
});

app.get('/api/candidate/support/tickets', requireCandidateAuth, (req, res) => {
  const db = readDb();
  res.json({ tickets: db.supportTickets.filter((t) => t.candidateId === req.candidateId).reverse() });
});

app.post('/api/candidate/support/tickets', requireCandidateAuth, (req, res) => {
  const { subject, category, description } = req.body;
  if (!subject || !description) return res.status(400).json({ error: 'Subject and description are required.' });
  const db = readDb();
  const ticket = {
    id: `TKT-${Math.floor(100000 + Math.random() * 900000)}`,
    candidateId: req.candidateId,
    subject,
    category: category || 'General',
    description,
    status: 'Open',
    createdAt: new Date().toISOString(),
  };
  db.supportTickets.push(ticket);
  writeDb(db);
  res.status(201).json({ ticket });
});

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, { cors: { origin: '*', methods: ['GET', 'POST'] } });
const onlineUsers = new Set();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const payload = verifyToken(token);
  if (payload?.id) {
    socket.userId = payload.id;
    socket.userRole = payload.role || 'candidate';
    socket.userScope = payload.scope || 'candidate';
    socket.companyId = payload.companyId || null;
  }
  next();
});

io.on('connection', (socket) => {
  if (socket.userId) {
    onlineUsers.add(socket.userId);
    socket.join(`user:${socket.userId}`);
    if (socket.companyId) socket.join(`company:${socket.companyId}`);
    if (socket.userScope === 'super_admin' || socket.userRole === 'super_admin' || socket.userRole === 'Super Admin') {
      socket.join('super_admin');
    }
    io.emit('user_online', { userId: socket.userId });
  }
  socket.on('join_conversation', (convId) => {
    if (convId) socket.join(convId);
  });
  socket.on('typing_start', ({ conversationId }) => {
    if (conversationId) socket.to(conversationId).emit('typing_start', { conversationId, userId: socket.userId });
  });
  socket.on('typing_stop', ({ conversationId }) => {
    if (conversationId) socket.to(conversationId).emit('typing_stop', { conversationId, userId: socket.userId });
  });
  socket.on('disconnect', () => {
    if (socket.userId) {
      onlineUsers.delete(socket.userId);
      io.emit('user_offline', { userId: socket.userId });
    }
  });
});

// Mount Company Portal API
app.use(
  '/api/company',
  createCompanyRouter({
    readDb,
    writeDb,
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
    rateLimit,
    io,
  })
);

// Mount Super Admin Portal API
app.use(
  '/api/super-admin',
  createSuperAdminRouter({
    readDb,
    writeDb,
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
    rateLimit,
    io,
  })
);

app.use('/api/exams', createExamRouter({ readDb, writeDb, requireCandidateAuth, verifyToken, io }));
app.use('/api/candidate/resume-engine', createResumeRouter({ readDb, writeDb, requireCandidateAuth }));
app.use('/api/candidate/automation', createAutomationRouter({ readDb, writeDb, requireCandidateAuth }));
app.use('/api/candidate/network', createNetworkMlRouter({ readDb, writeDb, requireCandidateAuth, io }));
app.use('/api/messages', createMessagingRouter({ readDb, writeDb, requireCandidateAuth, io, onlineUsers }));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('Unhandled API error:', err);
  res.status(err.status || 500).json({ error: process.env.NODE_ENV === 'production' ? 'Internal server error.' : err.message || 'Internal server error.' });
});

initPostgresSchema()
  .then(async (r) => {
    if (r.connected) {
      console.log('PostgreSQL connected & schema verified.');
      await runMigrations('up').catch((err) => console.error('Migration error:', err.message));
      await hydrateDbFromPostgres();
    }
  })
  .catch((err) => console.error('PostgreSQL init error:', err.message));

initRedis()
  .then((r) => {
    if (r.connected) console.log('Redis connected.');
  })
  .catch((err) => console.error('Redis init error:', err.message));

initMongo()
  .then((r) => {
    if (r.connected) console.log('MongoDB connected.');
  })
  .catch((err) => console.error('MongoDB init error:', err.message));

initElasticsearch()
  .then((r) => {
    if (r.connected) console.log('Elasticsearch connected & indices verified.');
  })
  .catch((err) => console.error('Elasticsearch init error:', err.message));

httpServer.listen(PORT, () => {
  console.log(`JobNest Candidate API running on http://localhost:${PORT}`);
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  httpServer.close(async () => {
    try {
      io.close();
      await pgWriteQueue;
      await Promise.allSettled([closePostgresPool(), closeRedis(), closeMongo()]);
    } catch (err) {
      console.error('Error during shutdown:', err);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
