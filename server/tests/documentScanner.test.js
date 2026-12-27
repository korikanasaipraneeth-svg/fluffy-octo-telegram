import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanDocumentImage } from '../ml/documentScanner.js';
import { extractResumeDocument, parseResumeInformation, analyzeAtsMatch } from '../ml/atsAnalyzer.js';

const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'C:\\Python314\\python.exe' : 'python3');

test('scanDocumentImage preprocesses an image and extractResumeDocument runs OCR + ATS', async () => {
  const tmpPng = path.join(os.tmpdir(), `test-resume-${Date.now()}.png`);
  try {
    // Generate a clean synthetic resume image using PIL
    const pyScript = `
from PIL import Image, ImageDraw, ImageFont
img = Image.new("RGB", (900, 400), color=(245, 245, 245))
d = ImageDraw.Draw(img)
d.text((40, 40), "JANE DOE", fill=(10, 10, 10))
d.text((40, 80), "Senior Software Engineer | jane.doe@example.com | +1 555 234 5678", fill=(20, 20, 20))
d.text((40, 130), "SKILLS: JavaScript, TypeScript, React, Node.js, PostgreSQL, Docker", fill=(20, 20, 20))
d.text((40, 180), "EXPERIENCE: Built scalable web applications and REST APIs.", fill=(20, 20, 20))
img.save(r"${tmpPng}")
`;
    execFileSync(PYTHON_BIN, ['-c', pyScript]);
    const imgBuffer = fs.readFileSync(tmpPng);

    const scanResult = await scanDocumentImage(imgBuffer, '.png');
    assert.ok(Buffer.isBuffer(scanResult.buffer) && scanResult.buffer.length > 0);
    assert.ok(Array.isArray(scanResult.meta.enhancementApplied));

    const extraction = await extractResumeDocument({ fileName: 'jane_resume.png', buffer: imgBuffer });
    assert.equal(extraction.docType, 'IMAGE_OCR');
    assert.equal(extraction.usedOcr, true);
    assert.equal(extraction.ocrPagesProcessed, 1);
    assert.ok(extraction.text.length > 20);

    const parsed = parseResumeInformation(extraction.text);
    assert.ok(parsed && typeof parsed === 'object');

    const ats = analyzeAtsMatch({
      resumeText: extraction.text,
      jobDescription: 'Looking for a Senior Software Engineer with React, Node.js, TypeScript, and PostgreSQL.',
      parsedResumeOverride: parsed,
    });
    assert.ok(ats.score >= 0 && ats.score <= 100);
  } finally {
    if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);
  }
});
