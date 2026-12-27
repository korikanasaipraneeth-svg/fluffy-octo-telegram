import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCANNER_SCRIPT = path.join(__dirname, 'documentScanner.py');

const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'C:\\Python314\\python.exe' : 'python3');

/**
 * Runs the OpenCV/PIL document scanner on an image buffer.
 * Detects document boundaries, applies perspective correction if skewed,
 * enhances contrast (CLAHE) and sharpness, and falls back safely to the
 * original buffer if Python/OpenCV is unavailable.
 */
export async function scanDocumentImage(buffer, ext = '.png') {
  const tmpId = crypto.randomUUID();
  const safeExt = ext && ext.startsWith('.') ? ext : `.${ext || 'png'}`;
  const inPath = path.join(os.tmpdir(), `docscan-in-${tmpId}${safeExt}`);
  const outPath = path.join(os.tmpdir(), `docscan-out-${tmpId}.png`);

  try {
    fs.writeFileSync(inPath, buffer);
    const { stdout } = await execFileAsync(PYTHON_BIN, [SCANNER_SCRIPT, inPath, outPath], {
      timeout: 20000,
    });

    const meta = JSON.parse((stdout || '{}').trim() || '{}');
    if (fs.existsSync(outPath)) {
      const scannedBuffer = fs.readFileSync(outPath);
      return {
        buffer: scannedBuffer,
        meta: {
          boundaryDetected: Boolean(meta.boundaryDetected),
          perspectiveCorrected: Boolean(meta.perspectiveCorrected),
          isFlatDocument: meta.isFlatDocument !== false,
          enhancementApplied: Array.isArray(meta.enhancementApplied) ? meta.enhancementApplied : [],
          warnings: Array.isArray(meta.warnings) ? meta.warnings : [],
        },
      };
    }
    throw new Error('Scanner did not produce an output image.');
  } catch (err) {
    return {
      buffer,
      meta: {
        boundaryDetected: false,
        perspectiveCorrected: false,
        isFlatDocument: true,
        enhancementApplied: [],
        warnings: [`Document scanner fallback used: ${err?.message || 'unavailable'}`],
      },
    };
  } finally {
    try { if (fs.existsSync(inPath)) fs.unlinkSync(inPath); } catch { /* ignore */ }
    try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch { /* ignore */ }
  }
}
