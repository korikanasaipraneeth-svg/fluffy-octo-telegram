import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'zlib';
import {
  extractResumeDocument,
  parseResumeInformation,
  analyzeResumeStructure,
  parseJobDescription,
  analyzeAtsMatch,
} from '../ml/atsAnalyzer.js';

function buildMinimalZipBuffer(fileName, content) {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const rawBuf = Buffer.from(content, 'utf8');
  const compressed = zlib.deflateRawSync(rawBuf);
  const header = Buffer.alloc(30 + nameBuf.length);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(0, 6);
  header.writeUInt16LE(8, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt32LE(0, 14);
  header.writeUInt32LE(compressed.length, 18);
  header.writeUInt32LE(rawBuf.length, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  header.writeUInt16LE(0, 28);
  nameBuf.copy(header, 30);
  return Buffer.concat([header, compressed]);
}

test('extractResumeDocument extracts TXT resume and rejects empty/unsupported/corrupted files', async () => {
  const txtBuf = Buffer.from('Alex Johnson\nalex@example.com\n+1 555-123-4567\nSkills: React, Node.js, PostgreSQL', 'utf8');
  const res = await extractResumeDocument({ fileName: 'resume.txt', buffer: txtBuf });
  assert.equal(res.docType, 'TXT_DOCUMENT');
  assert.ok(res.text.includes('Alex Johnson'));

  await assert.rejects(
    () => extractResumeDocument({ fileName: 'resume.exe', buffer: txtBuf }),
    /Unsupported file format/
  );
  await assert.rejects(
    () => extractResumeDocument({ fileName: 'empty.txt', buffer: Buffer.alloc(0) }),
    /empty/i
  );
  await assert.rejects(
    () => extractResumeDocument({ fileName: 'bad.pdf', buffer: Buffer.from('NOT_A_PDF') }),
    /Corrupted or invalid PDF/
  );
});

test('extractResumeDocument extracts valid DOCX XML and rejects corrupted DOCX', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Jane Doe</w:t></w:r></w:p><w:p><w:r><w:t>Python, Django, AWS</w:t></w:r></w:p></w:body></w:document>';
  const docxBuf = buildMinimalZipBuffer('word/document.xml', xml);
  const res = await extractResumeDocument({ fileName: 'jane.docx', buffer: docxBuf });
  assert.equal(res.docType, 'DOCX_DOCUMENT');
  assert.ok(res.text.includes('Jane Doe'));
  assert.ok(res.text.includes('Python, Django, AWS'));

  await assert.rejects(
    () => extractResumeDocument({ fileName: 'bad.docx', buffer: Buffer.from('corrupt') }),
    /Corrupted or invalid DOCX/
  );
});

test('parseResumeInformation & analyzeAtsMatch compute real weighted scores', () => {
  const resumeText = [
    'Alex Johnson',
    'alex.johnson@example.com | +1 555-234-5678 | Austin, TX',
    'https://linkedin.com/in/alexjohnson https://github.com/alexjohnson',
    'Summary',
    'Senior Full-Stack Engineer with 5 years of experience building React and Node.js applications.',
    'Experience',
    'Senior Software Engineer - Acme Corp (Jan 2021 - Present)',
    '- Built scalable APIs in Node.js and PostgreSQL, reducing latency by 35%.',
    'Education',
    'B.Tech in Computer Science, State University, 2019, CGPA: 8.6',
    'Projects',
    '- Real-time Analytics Dashboard using React, TypeScript, and Docker',
    'Certifications',
    '- AWS Certified Developer',
  ].join('\n');

  const info = parseResumeInformation(resumeText);
  assert.equal(info.personal.fullName, 'Alex Johnson');
  assert.equal(info.personal.email, 'alex.johnson@example.com');
  assert.ok(info.technicalSkills.all.includes('React'));
  assert.ok(info.technicalSkills.all.includes('Node.js'));
  assert.ok(info.technicalSkills.all.includes('PostgreSQL'));

  const quality = analyzeResumeStructure(resumeText, info);
  assert.equal(quality.sectionCompletenessPct, 100);

  const relevantJd = `Senior Full-Stack Engineer
  We need 4+ years of experience with React, Node.js, TypeScript, PostgreSQL, Docker, and AWS.
  Bachelor's degree in Computer Science required.`;
  const relevantMatch = analyzeAtsMatch({ resumeText, jobDescription: relevantJd });
  assert.ok(relevantMatch.overallScore >= 65);
  assert.ok(relevantMatch.matchedSkills.includes('React'));
  assert.equal(relevantMatch.missingSkills.length, 0);

  const unrelatedJd = `Registered Nurse
  Requires RN license, clinical patient care, ICU experience, and HIPAA compliance.`;
  const unrelatedMatch = analyzeAtsMatch({ resumeText, jobDescription: unrelatedJd });
  assert.ok(unrelatedMatch.overallScore < relevantMatch.overallScore);

  const jdParsed = parseJobDescription(relevantJd);
  assert.equal(jdParsed.jobTitle, 'Senior Full-Stack Engineer');
});
