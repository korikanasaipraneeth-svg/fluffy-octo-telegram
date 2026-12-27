import { createRequire } from 'module';
import path from 'path';
import zlib from 'zlib';
import Tesseract from 'tesseract.js';
import { scanDocumentImage } from './documentScanner.js';

const require = createRequire(import.meta.url);
const pdfParseModule = require('pdf-parse');

export const MAX_RESUME_FILE_SIZE_BYTES = Number(process.env.MAX_RESUME_FILE_SIZE_BYTES || 10 * 1024 * 1024);
export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.docx', '.doc', '.txt', '.png', '.jpg', '.jpeg', '.webp', '.tiff', '.tif'];
export const IMAGE_RESUME_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.tiff', '.tif'];

const SKILL_SYNONYMS = {
  javascript: ['js', 'ecmascript', 'es6'],
  typescript: ['ts'],
  'node.js': ['node', 'nodejs'],
  react: ['reactjs', 'react.js'],
  'next.js': ['nextjs', 'next'],
  vue: ['vuejs', 'vue.js'],
  angular: ['angularjs'],
  python: ['py'],
  postgresql: ['postgres', 'psql'],
  mongodb: ['mongo'],
  kubernetes: ['k8s'],
  docker: ['containerization'],
  aws: ['amazon web services'],
  gcp: ['google cloud', 'google cloud platform'],
  azure: ['microsoft azure'],
  'c++': ['cpp'],
  'c#': ['csharp', '.net', 'dotnet'],
  sql: ['structured query language'],
  html: ['html5'],
  css: ['css3'],
  tailwind: ['tailwindcss', 'tailwind css'],
  express: ['expressjs', 'express.js'],
  graphql: ['gql'],
  'rest api': ['restful', 'rest apis', 'rest'],
  'ci/cd': ['cicd', 'github actions', 'jenkins', 'gitlab ci'],
  git: ['github', 'gitlab', 'bitbucket'],
  'machine learning': ['ml'],
  'artificial intelligence': ['ai'],
  nlp: ['natural language processing'],
};

const SKILL_TAXONOMY = {
  programmingLanguages: [
    'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'C', 'Go', 'Golang',
    'Rust', 'Ruby', 'PHP', 'Swift', 'Kotlin', 'Scala', 'R', 'SQL', 'Bash', 'Shell',
  ],
  frontend: [
    'React', 'Next.js', 'Vue', 'Angular', 'Svelte', 'HTML', 'CSS', 'Tailwind',
    'Sass', 'Redux', 'Webpack', 'Vite', 'Bootstrap', 'Material UI',
  ],
  backend: [
    'Node.js', 'Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring Boot',
    'ASP.NET', 'GraphQL', 'REST API', 'gRPC', 'Microservices', 'Socket.io',
  ],
  databases: [
    'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Elasticsearch', 'SQLite',
    'DynamoDB', 'Cassandra', 'Oracle', 'Firebase', 'Supabase',
  ],
  frameworks: [
    'TensorFlow', 'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy', 'LangChain',
    'React Native', 'Flutter', 'Electron', 'Jest', 'Playwright', 'Cypress',
  ],
  developerTools: [
    'Git', 'GitHub', 'GitLab', 'Docker', 'Kubernetes', 'CI/CD', 'Jenkins',
    'Jira', 'Figma', 'Postman', 'Linux', 'Nginx', 'Terraform',
  ],
  cloud: [
    'AWS', 'Azure', 'GCP', 'Vercel', 'Netlify', 'Cloudflare', 'Heroku', 'DigitalOcean',
  ],
};

const ALL_KNOWN_SKILLS = Array.from(new Set(Object.values(SKILL_TAXONOMY).flat()));

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'will',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'our', 'their', 'they', 'them',
  'can', 'could', 'should', 'would', 'may', 'might', 'must', 'shall', 'into', 'onto',
  'about', 'above', 'below', 'between', 'through', 'during', 'before', 'after', 'all',
  'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'than', 'too',
  'very', 'just', 'also', 'well', 'only', 'then', 'when', 'where', 'which', 'while',
  'who', 'whom', 'whose', 'what', 'how', 'why', 'its', 'his', 'her', 'she', 'him',
  'job', 'role', 'work', 'team', 'company', 'candidate', 'position', 'looking', 'join',
  'using', 'used', 'including', 'required', 'preferred', 'responsibilities', 'requirements',
  'experience', 'skills', 'ability', 'strong', 'good', 'excellent', 'knowledge', 'years',
]);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(text = '') {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .trim();
}

function extractZipEntries(buffer) {
  // Prefer parsing the Central Directory via End of Central Directory (EOCD),
  // because real-world DOCX files (Word, Google Docs, LibreOffice) often set
  // general-purpose bit 3 (data descriptor) where local header compressedSize is 0.
  const minEocdOffset = Math.max(0, buffer.length - 65557);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= minEocdOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const entries = [];
    const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
    let cdOffset = buffer.readUInt32LE(eocdOffset + 16);

    for (let i = 0; i < totalEntries && cdOffset + 46 <= buffer.length; i++) {
      if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;
      const compression = buffer.readUInt16LE(cdOffset + 10);
      const compressedSize = buffer.readUInt32LE(cdOffset + 20);
      const fileNameLen = buffer.readUInt16LE(cdOffset + 28);
      const extraLen = buffer.readUInt16LE(cdOffset + 30);
      const commentLen = buffer.readUInt16LE(cdOffset + 32);
      const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);

      const nameStart = cdOffset + 46;
      const nameEnd = nameStart + fileNameLen;
      if (nameEnd > buffer.length) break;
      const name = buffer.subarray(nameStart, nameEnd).toString('utf8');

      if (localHeaderOffset + 30 <= buffer.length && buffer.readUInt32LE(localHeaderOffset) === 0x04034b50) {
        const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + compressedSize;
        if (dataEnd <= buffer.length) {
          entries.push({
            name,
            compression,
            compressedData: buffer.subarray(dataStart, dataEnd),
          });
        }
      }

      cdOffset = nameEnd + extraLen + commentLen;
    }
    if (entries.length > 0) return entries;
  }

  // Fallback: sequential local file header scan (for minimal synthetic ZIPs)
  const entries = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    const sig = buffer.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > buffer.length) break;
    const name = buffer.subarray(nameStart, nameEnd).toString('utf8');
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) break;
    const compressedData = buffer.subarray(dataStart, dataEnd);
    entries.push({ name, compression, compressedData });
    offset = dataEnd;
  }
  return entries;
}

function decodeXmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function extractTextFromDocxBuffer(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error('Corrupted or invalid DOCX file (missing ZIP archive header).');
  }
  const entries = extractZipEntries(buffer);
  const docEntry = entries.find((e) => e.name === 'word/document.xml');
  if (!docEntry) {
    throw new Error('Unsupported or corrupted DOCX file (missing word/document.xml).');
  }

  const targetEntries = entries.filter(
    (e) =>
      e.name === 'word/document.xml' ||
      /^word\/header\d*\.xml$/i.test(e.name) ||
      /^word\/footer\d*\.xml$/i.test(e.name)
  );

  const parts = [];
  for (const entry of targetEntries) {
    let xmlBuffer;
    try {
      if (entry.compression === 0) {
        xmlBuffer = entry.compressedData;
      } else if (entry.compression === 8) {
        xmlBuffer = zlib.inflateRawSync(entry.compressedData);
      } else {
        continue;
      }
    } catch {
      throw new Error('Corrupted DOCX archive: failed to decompress document XML.');
    }

    const xml = xmlBuffer.toString('utf8');
    const withBreaks = xml
      .replace(/<w:numPr\b[\s\S]*?<\/w:numPr>/gi, '<w:t>• </w:t>')
      .replace(/<w:br\b[^>]*\/>/gi, '\n')
      .replace(/<\/w:tc>/gi, ' | ')
      .replace(/<\/w:p>/gi, '\n')
      .replace(/<\/w:tr>/gi, '\n')
      .replace(/<w:tab\b[^>]*\/>/gi, ' ');
    const textMatches = withBreaks.match(/<w:t[^>]*>[\s\S]*?<\/w:t>|\n| \| /g) || [];
    const text = textMatches
      .map((token) => (token === '\n' || token === ' | ' ? token : decodeXmlEntities(token.replace(/<[^>]+>/g, ''))))
      .join(' ')
      .replace(/[ \t]+\|/g, ' |')
      .replace(/\|\s*\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    if (text) parts.push(text);
  }

  const combined = parts.join('\n\n').trim();
  if (!combined) {
    throw new Error('DOCX document appears to be empty or contains no readable text.');
  }
  return combined;
}

async function extractPdfWithOcrFallback(buffer) {
  if (!buffer.subarray(0, 5).toString('ascii').startsWith('%PDF-')) {
    throw new Error('Corrupted or invalid PDF file (missing %PDF- header).');
  }

  if (typeof pdfParseModule?.PDFParse !== 'function') {
    throw new Error('PDF parser is not available in this environment.');
  }

  const parser = new pdfParseModule.PDFParse({ data: buffer });
  let pageCount = 1;
  let extractedText = '';
  let usedOcr = false;
  let ocrPagesProcessed = 0;
  const warnings = [];

  try {
    let infoResult = null;
    try {
      infoResult = await parser.getInfo();
      pageCount = Number(infoResult?.total || 1);
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('password') || msg.includes('encrypted')) {
        throw new Error('Password-protected PDFs cannot be processed. Please upload an unlocked PDF.');
      }
      throw new Error('Corrupted or unreadable PDF document.');
    }

    let textResult = null;
    try {
      textResult = await parser.getText();
      const rawPdfText = String(textResult?.text || '').replace(/--\s*\d+\s+of\s+\d+\s*--/g, '');
      extractedText = normalizeText(rawPdfText);
      if (textResult?.total) pageCount = Number(textResult.total);
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('password') || msg.includes('encrypted')) {
        throw new Error('Password-protected PDFs cannot be processed. Please upload an unlocked PDF.');
      }
      throw new Error('Failed to extract text from PDF document.');
    }

    const charsPerPage = pageCount > 0 ? extractedText.length / pageCount : extractedText.length;
    const needsOcr = extractedText.length < 40 || charsPerPage < 20;

    if (needsOcr) {
      usedOcr = true;
      let screenshotResult = null;
      const ocrParser = new pdfParseModule.PDFParse({ data: Uint8Array.from(buffer) });
      try {
        screenshotResult = await ocrParser.getScreenshot({ scale: 2, imageDataUrl: true, imageBuffer: false });
      } catch {
        throw new Error('Scanned PDF detected, but page rendering for OCR failed.');
      } finally {
        if (typeof ocrParser.destroy === 'function') {
          await ocrParser.destroy().catch(() => {});
        }
      }

      const pages = Array.isArray(screenshotResult?.pages) ? screenshotResult.pages : [];
      if (pages.length === 0) {
        throw new Error('Scanned PDF detected, but no pages could be rendered for OCR.');
      }

      const ocrTexts = [];
      const ocrConfidences = [];
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        let imgBuffer = null;
        if (page?.dataUrl && typeof page.dataUrl === 'string') {
          const base64Part = page.dataUrl.replace(/^data:image\/[^;]+;base64,/, '');
          imgBuffer = Buffer.from(base64Part, 'base64');
        } else if (page?.data || page?.imageBuffer || page?.buffer) {
          imgBuffer = Buffer.from(page.data || page.imageBuffer || page.buffer);
        }
        if (!imgBuffer || imgBuffer.length === 0) continue;
        try {
          const { buffer: scannedPageBuffer } = await scanDocumentImage(imgBuffer, '.png');
          const { data } = await Tesseract.recognize(scannedPageBuffer, 'eng');
          const pageText = normalizeText(data?.text || '');
          if (pageText) {
            ocrTexts.push(pageText);
          }
          if (typeof data?.confidence === 'number') {
            ocrConfidences.push(data.confidence);
          }
          ocrPagesProcessed += 1;
        } catch {
          warnings.push(`OCR failed on page ${i + 1}.`);
        }
      }

      const combinedOcr = ocrTexts.join('\n\n').trim();
      if (!combinedOcr) {
        throw new Error('OCR completed but could not extract readable text from this scanned PDF.');
      }
      extractedText = combinedOcr;
      if (ocrConfidences.length > 0) {
        const avgConf = Math.round(ocrConfidences.reduce((a, b) => a + b, 0) / ocrConfidences.length);
        if (avgConf < 60) {
          warnings.push(`Low OCR confidence (${avgConf}%). Please review and correct the extracted text before running ATS analysis.`);
        }
      }
    }

    if (!extractedText) {
      throw new Error('PDF document is empty or contains no extractable text.');
    }

    return {
      text: extractedText,
      pageCount,
      docType: usedOcr ? 'SCANNED_PDF_OCR' : 'EXTRACTABLE_PDF',
      usedOcr,
      ocrPagesProcessed,
      warnings,
    };
  } finally {
    if (typeof parser.destroy === 'function') {
      await parser.destroy().catch(() => {});
    }
  }
}

export async function extractResumeDocument({ fileName, buffer }) {
  if (!fileName || !Buffer.isBuffer(buffer)) {
    throw new Error('A valid resume file is required.');
  }
  const ext = path.extname(fileName).toLowerCase();
  if (!ALLOWED_RESUME_EXTENSIONS.includes(ext)) {
    throw new Error(`Unsupported file format (${ext || 'unknown'}). Supported formats: PDF, DOCX, TXT, PNG, JPG, WEBP.`);
  }
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty (0 bytes).');
  }
  if (buffer.length > MAX_RESUME_FILE_SIZE_BYTES) {
    const maxMb = Math.round((MAX_RESUME_FILE_SIZE_BYTES / (1024 * 1024)) * 10) / 10;
    throw new Error(`File exceeds maximum allowed size of ${maxMb} MB.`);
  }

  if (IMAGE_RESUME_EXTENSIONS.includes(ext)) {
    try {
      const { buffer: scannedBuffer, meta: scanMeta } = await scanDocumentImage(buffer, ext);
      const { data } = await Tesseract.recognize(scannedBuffer, 'eng');
      const text = normalizeText(data?.text || '');
      if (!text) {
        throw new Error('OCR completed but could not extract readable text from this image.');
      }
      const ocrConfidence = typeof data?.confidence === 'number' ? Math.round(data.confidence) : null;
      const warnings = [...(scanMeta?.warnings || [])];
      if (ocrConfidence !== null && ocrConfidence < 60) {
        warnings.push(`Low OCR confidence (${ocrConfidence}%). Please review and correct the extracted text before running ATS analysis.`);
      }
      return {
        text,
        pageCount: 1,
        docType: 'IMAGE_OCR',
        usedOcr: true,
        ocrPagesProcessed: 1,
        ocrConfidence,
        scanMeta,
        warnings,
      };
    } catch (err) {
      throw new Error(err?.message?.includes('OCR') ? err.message : `OCR failed on image: ${err?.message || 'Unknown error'}`);
    }
  }

  if (ext === '.pdf') {
    return extractPdfWithOcrFallback(buffer);
  }
  if (ext === '.docx') {
    const text = extractTextFromDocxBuffer(buffer);
    return {
      text,
      pageCount: 1,
      docType: 'DOCX_DOCUMENT',
      usedOcr: false,
      ocrPagesProcessed: 0,
      warnings: [],
    };
  }
  if (ext === '.doc') {
    // Legacy binary .doc: extract readable ASCII/UTF-16 text runs
    const asciiRuns = (buffer.toString('latin1').match(/[\x20-\x7E\r\n]{4,}/g) || [])
      .filter((s) => /[a-zA-Z]{2,}/.test(s))
      .join('\n');
    const text = normalizeText(asciiRuns);
    if (!text || text.length < 30) {
      throw new Error('Legacy .doc file contains insufficient readable text. Please save as .docx or .pdf.');
    }
    return {
      text,
      pageCount: 1,
      docType: 'DOC_DOCUMENT',
      usedOcr: false,
      ocrPagesProcessed: 0,
      warnings: ['Legacy .doc format extracted via text-run fallback; .docx or .pdf is recommended for best accuracy.'],
    };
  }
  // .txt
  const text = normalizeText(buffer.toString('utf8'));
  if (!text) {
    throw new Error('TXT file is empty or contains no readable text.');
  }
  return {
    text,
    pageCount: 1,
    docType: 'TXT_DOCUMENT',
    usedOcr: false,
    ocrPagesProcessed: 0,
    warnings: [],
  };
}

function extractSectionBlock(text, headingPatterns) {
  const lines = text.split('\n').map((l) => l.trim());
  const allHeadings = /^(summary|professional summary|career objective|objective|experience|work experience|employment|education|academic|skills|technical skills|projects|internships|certifications|achievements|awards|training|publications|languages|soft skills)\b[:\s-]*$/i;
  let capturing = false;
  const captured = [];

  for (const line of lines) {
    if (!line) {
      if (capturing && captured.length > 0) captured.push('');
      continue;
    }
    if (headingPatterns.some((re) => re.test(line))) {
      capturing = true;
      continue;
    }
    if (capturing && allHeadings.test(line)) {
      break;
    }
    if (capturing) {
      captured.push(line);
    }
  }
  return captured.join('\n').trim();
}

function matchSkillInText(text, skill) {
  const lower = skill.toLowerCase();
  const candidates = [lower, ...(SKILL_SYNONYMS[lower] || [])];
  return candidates.some((term) => {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`, 'i');
    return pattern.test(text);
  });
}

export function parseResumeInformation(rawText = '') {
  const text = normalizeText(rawText);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/);
  const linkedinMatch = text.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = text.match(/https?:\/\/(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const urlMatches = text.match(/https?:\/\/[^\s)]+/gi) || [];
  const portfolioUrl =
    urlMatches.find((u) => !/linkedin\.com|github\.com/i.test(u)) || 'Not Found';

  const firstLine = lines[0] || '';
  const looksLikeName =
    firstLine &&
    firstLine.length <= 45 &&
    !/[@\d]|http|resume|curriculum/i.test(firstLine) &&
    firstLine.split(/\s+/).length <= 5;
  const fullName = looksLikeName ? firstLine : 'Not Found';

  const locationMatch = text.match(
    /\b([A-Z][a-zA-Z\s]{2,20},\s*(?:[A-Z]{2}|India|USA|UK|Canada|Remote))\b/
  );

  const summaryBlock = extractSectionBlock(text, [/^(professional summary|summary)\b/i]);
  const objectiveBlock = extractSectionBlock(text, [/^(career objective|objective)\b/i]);
  const expYearsMatch = text.match(/(\d+(?:\.\d+)?)\+?\s*(?:years|yrs)\s*(?:of)?\s*(?:experience)?/i);

  const experienceBlock = extractSectionBlock(text, [/^(work experience|experience|employment)\b/i]);
  const dateRanges = text.match(
    /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\s*[-–—to]+\s*(?:Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|\d{4})/gi
  ) || [];

  const jobTitleMatches = text.match(
    /\b((?:Senior|Junior|Lead|Full[- ]Stack|Frontend|Backend|Software|Data|ML|AI|DevOps|Product|QA)\s+(?:Engineer|Developer|Analyst|Scientist|Manager|Architect|Intern))\b/gi
  ) || [];

  const educationBlock = extractSectionBlock(text, [/^(education|academic)\b/i]);
  const degreeMatch = text.match(
    /\b(B\.?Tech|B\.?E\.?|B\.?Sc|M\.?Tech|M\.?Sc|MBA|MCA|BCA|Ph\.?D|Bachelor(?:'s)?|Master(?:'s)?)\b[^\n,]*/i
  );
  const collegeMatch = text.match(
    /\b([A-Z][A-Za-z0-9\s&.-]{3,50}(?:University|Institute|College|School|IIT|NIT|BITS))\b/
  );
  const gradYearMatch = (educationBlock || text).match(/\b(19\d{2}|20[0-3]\d)\b/);
  const cgpaMatch = text.match(/(?:CGPA|GPA|Percentage)\s*[:\-]?\s*(\d+(?:\.\d+)?\s*%?(?:\s*\/\s*\d+(?:\.\d+)?)?)/i);

  const technicalSkills = {};
  const allTechSkills = [];
  for (const [category, list] of Object.entries(SKILL_TAXONOMY)) {
    const found = list.filter((skill) => matchSkillInText(text, skill));
    technicalSkills[category] = found;
    allTechSkills.push(...found);
  }

  const projectsBlock = extractSectionBlock(text, [/^projects?\b/i]);
  const internshipsBlock = extractSectionBlock(text, [/^internships?\b/i]);
  const certificationsBlock = extractSectionBlock(text, [/^certifications?\b/i]);
  const achievementsBlock = extractSectionBlock(text, [/^(achievements?|awards?)\b/i]);
  const trainingBlock = extractSectionBlock(text, [/^training\b/i]);
  const publicationsBlock = extractSectionBlock(text, [/^publications?\b/i]);
  const languagesBlock = extractSectionBlock(text, [/^languages?\b/i]);
  const softSkillsList = [
    'Communication', 'Leadership', 'Teamwork', 'Problem Solving', 'Critical Thinking',
    'Time Management', 'Adaptability', 'Collaboration', 'Agile', 'Scrum',
  ];
  const foundSoftSkills = softSkillsList.filter((s) => matchSkillInText(text, s));

  return {
    personal: {
      fullName,
      email: emailMatch ? emailMatch[0] : 'Not Found',
      phone: phoneMatch ? phoneMatch[0] : 'Not Found',
      location: locationMatch ? locationMatch[1] : 'Not Found',
      linkedinUrl: linkedinMatch ? linkedinMatch[0] : 'Not Found',
      githubUrl: githubMatch ? githubMatch[0] : 'Not Found',
      portfolioUrl,
    },
    professional: {
      summary: summaryBlock || 'Not Found',
      careerObjective: objectiveBlock || 'Not Found',
      totalExperience: expYearsMatch ? `${expYearsMatch[1]} years` : 'Not Found',
      jobTitles: Array.from(new Set(jobTitleMatches)).slice(0, 8),
      companies: [],
      employmentDates: Array.from(new Set(dateRanges)).slice(0, 8),
      experiencePreview: experienceBlock ? experienceBlock.slice(0, 400) : 'Not Found',
    },
    education: {
      degree: degreeMatch ? degreeMatch[0].trim() : 'Not Found',
      institution: collegeMatch ? collegeMatch[1].trim() : 'Not Found',
      specialization: 'Not Found',
      graduationYear: gradYearMatch ? gradYearMatch[1] : 'Not Found',
      cgpaOrPercentage: cgpaMatch ? cgpaMatch[1].trim() : 'Not Found',
    },
    technicalSkills: {
      ...technicalSkills,
      all: Array.from(new Set(allTechSkills)),
    },
    other: {
      projects: projectsBlock ? projectsBlock.split('\n').filter(Boolean).slice(0, 6) : [],
      internships: internshipsBlock ? internshipsBlock.split('\n').filter(Boolean).slice(0, 4) : [],
      certifications: certificationsBlock ? certificationsBlock.split('\n').filter(Boolean).slice(0, 6) : [],
      achievements: achievementsBlock ? achievementsBlock.split('\n').filter(Boolean).slice(0, 5) : [],
      training: trainingBlock ? trainingBlock.split('\n').filter(Boolean).slice(0, 4) : [],
      publications: publicationsBlock ? publicationsBlock.split('\n').filter(Boolean).slice(0, 4) : [],
      languages: languagesBlock ? languagesBlock.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) : [],
      softSkills: foundSoftSkills,
    },
  };
}

export function analyzeResumeStructure(text = '', parsedInfo = null) {
  const info = parsedInfo || parseResumeInformation(text);
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const hasBulletPoints = /(?:^|\n)\s*[-•*]\s+/m.test(text);
  const hasMetrics = /\b\d+%|\$\d+|\d+\+\s*(?:users|clients|projects|years)/i.test(text);

  const sectionsPresent = [];
  const missingSections = [];
  const checks = [
    ['Summary / Objective', info.professional.summary !== 'Not Found' || info.professional.careerObjective !== 'Not Found'],
    ['Experience', info.professional.experiencePreview !== 'Not Found' || info.professional.jobTitles.length > 0],
    ['Education', info.education.degree !== 'Not Found' || info.education.institution !== 'Not Found'],
    ['Technical Skills', info.technicalSkills.all.length > 0],
    ['Projects', info.other.projects.length > 0],
    ['Certifications', info.other.certifications.length > 0],
  ];

  for (const [name, present] of checks) {
    if (present) sectionsPresent.push(name);
    else missingSections.push(name);
  }

  const formattingObservations = [];
  const parsingIssues = [];
  if (wordCount < 120) {
    parsingIssues.push('Resume text is very short (< 120 words). Key details may be missing.');
  }
  if (!hasBulletPoints) {
    formattingObservations.push('No bullet points detected; bulleted achievements improve ATS readability.');
  }
  if (!hasMetrics) {
    formattingObservations.push('No measurable metrics (%, $, counts) detected in experience or projects.');
  }
  if (info.personal.email === 'Not Found') {
    parsingIssues.push('Email address not detected.');
  }
  if (info.personal.phone === 'Not Found') {
    parsingIssues.push('Phone number not detected.');
  }

  return {
    wordCount,
    sectionCompletenessPct: Math.round((sectionsPresent.length / checks.length) * 100),
    sectionsPresent,
    missingSections,
    contactInfoAvailable: {
      email: info.personal.email !== 'Not Found',
      phone: info.personal.phone !== 'Not Found',
      linkedin: info.personal.linkedinUrl !== 'Not Found',
      github: info.personal.githubUrl !== 'Not Found',
    },
    readability: wordCount >= 200 ? 'Good' : wordCount >= 100 ? 'Fair' : 'Low',
    formattingObservations,
    parsingIssues,
  };
}

export function parseJobDescription(jdText = '') {
  const text = normalizeText(jdText);
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const jobTitle = lines[0] && lines[0].length <= 80 ? lines[0] : 'Target Role';

  const requiredSkills = ALL_KNOWN_SKILLS.filter((skill) => matchSkillInText(text, skill));
  const expMatch = text.match(/(\d+(?:\.\d+)?)\+?\s*(?:years|yrs)\s*(?:of)?\s*(?:experience)?/i);
  const eduMatch = text.match(/\b(Bachelor(?:'s)?|Master(?:'s)?|B\.?Tech|B\.?E\.?|M\.?Tech|Ph\.?D|Computer Science|Engineering)\b/gi);
  const certMatch = text.match(/\b(AWS Certified|Azure|GCP|PMP|Scrum Master|CISSP|CKA|Kubernetes)\b/gi);

  const tokens = Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9+#.\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    )
  ).slice(0, 50);

  return {
    jobTitle,
    requiredExperience: expMatch ? `${expMatch[1]}+ years` : 'Not specified',
    requiredTechnicalSkills: requiredSkills,
    preferredSkills: [],
    educationRequirements: eduMatch ? Array.from(new Set(eduMatch)) : [],
    certifications: certMatch ? Array.from(new Set(certMatch)) : [],
    industryKeywords: tokens,
  };
}

export function analyzeAtsMatch({ resumeText = '', jobDescription = '', parsedResumeOverride = null }) {
  const cleanResume = normalizeText(resumeText);
  const cleanJd = normalizeText(jobDescription);
  if (!cleanJd) {
    throw new Error('Job description is required for ATS analysis.');
  }
  if (!cleanResume) {
    throw new Error('Resume text or uploaded resume document is required for ATS analysis.');
  }

  const resumeInfo = parsedResumeOverride || parseResumeInformation(cleanResume);
  const resumeQuality = analyzeResumeStructure(cleanResume, resumeInfo);
  const jdInfo = parseJobDescription(cleanJd);

  const resumeSkillsSet = new Set((resumeInfo.technicalSkills?.all || []).map((s) => s.toLowerCase()));
  const jdSkills = jdInfo.requiredTechnicalSkills;

  const matchedSkills = jdSkills.filter(
    (s) => resumeSkillsSet.has(s.toLowerCase()) || matchSkillInText(cleanResume, s)
  );
  const missingSkills = jdSkills.filter((s) => !matchedSkills.includes(s));

  const skillMatchPct =
    jdSkills.length > 0 ? Math.round((matchedSkills.length / jdSkills.length) * 100) : 0;

  const lowerResume = cleanResume.toLowerCase();
  const matchedKeywords = [];
  const missingKeywords = [];
  const keywordFrequency = {};

  for (const kw of jdInfo.industryKeywords) {
    const re = new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'gi');
    const matches = cleanResume.match(re);
    if (matches && matches.length > 0) {
      matchedKeywords.push(kw);
      keywordFrequency[kw] = matches.length;
    } else if (lowerResume.includes(kw)) {
      matchedKeywords.push(kw);
      keywordFrequency[kw] = 1;
    } else {
      missingKeywords.push(kw);
    }
  }

  const keywordMatchPct =
    jdInfo.industryKeywords.length > 0
      ? Math.round((matchedKeywords.length / jdInfo.industryKeywords.length) * 100)
      : 0;

  const hasExp = resumeInfo.professional.experiencePreview !== 'Not Found' || resumeInfo.professional.jobTitles.length > 0;
  const experienceRelevancePct = hasExp ? (matchedSkills.length > 0 ? 80 : 50) : 20;

  const hasEdu = resumeInfo.education.degree !== 'Not Found' || resumeInfo.education.institution !== 'Not Found';
  const educationRelevancePct =
    jdInfo.educationRequirements.length === 0
      ? hasEdu ? 85 : 50
      : hasEdu ? 90 : 25;

  const projectRelevancePct =
    resumeInfo.other.projects.length > 0 ? (matchedSkills.length > 0 ? 85 : 60) : 25;

  const certificationRelevancePct =
    jdInfo.certifications.length === 0
      ? resumeInfo.other.certifications.length > 0 ? 90 : 60
      : resumeInfo.other.certifications.length > 0 ? 80 : 20;

  // Weighted ATS Score: 30% skills, 25% keywords, 15% experience, 10% education, 10% projects, 10% certifications
  const overallScore = Math.min(
    100,
    Math.round(
      skillMatchPct * 0.3 +
        keywordMatchPct * 0.25 +
        experienceRelevancePct * 0.15 +
        educationRelevancePct * 0.1 +
        projectRelevancePct * 0.1 +
        certificationRelevancePct * 0.1
    )
  );

  const compatibilityStatus =
    overallScore >= 75 ? 'Strong Match' : overallScore >= 50 ? 'Moderate Match' : 'Needs Improvement';

  const improvementSuggestions = [];
  const recommendedImprovements = [];

  if (missingSkills.length > 0) {
    improvementSuggestions.push(
      `Add or highlight experience with missing technical skills if you possess them: ${missingSkills.slice(0, 6).join(', ')}.`
    );
    recommendedImprovements.push(`Technical Skills Gap: ${missingSkills.slice(0, 8).join(', ')}`);
  }
  if (missingKeywords.length > 0) {
    improvementSuggestions.push(
      `Incorporate relevant job description keywords naturally: ${missingKeywords.slice(0, 6).join(', ')}.`
    );
  }
  if (resumeQuality.missingSections.length > 0) {
    recommendedImprovements.push(`Add missing resume sections: ${resumeQuality.missingSections.join(', ')}.`);
  }
  if (resumeQuality.formattingObservations.length > 0) {
    recommendedImprovements.push(...resumeQuality.formattingObservations);
  }

  return {
    overallScore,
    score: overallScore,
    compatibilityStatus,
    disclaimer:
      'This is an estimated ATS compatibility score based on local NLP matching, not a guaranteed employer ATS result.',
    categoryScores: {
      skillMatchPct,
      keywordMatchPct,
      experienceRelevancePct,
      educationRelevancePct,
      projectRelevancePct,
      certificationRelevancePct,
    },
    matchedSkills,
    missingSkills,
    matchedKeywords: matchedKeywords.slice(0, 25),
    missingKeywords: missingKeywords.slice(0, 20),
    keywordFrequency,
    resumeInfo,
    jobDescriptionInfo: jdInfo,
    resumeQuality,
    improvementSuggestions,
    recommendedImprovements,
    analyzedAt: new Date().toISOString(),
  };
}
