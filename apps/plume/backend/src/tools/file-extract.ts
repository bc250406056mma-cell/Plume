import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { createRequire } from 'module';
import { wsResolve } from './files.js';

const require = createRequire(import.meta.url);
// ─── Universal file reader (text / images / office docs / video / audio) ──
export const IMAGE_MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon', avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff'
};
export const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'wmv', 'flv', 'mpg', 'mpeg', '3gp']);
export const AUDIO_EXT = new Set(['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac', 'opus', 'wma', 'aiff']);
export const OFFICE_EXT = new Set(['doc', 'docx', 'ppt', 'pptx', 'xls']);
export const TEXT_EXT = new Set([
  'txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'log', 'xml', 'html', 'htm', 'css', 'scss', 'less',
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'py', 'java', 'c', 'cpp', 'h', 'hpp', 'cs', 'go', 'rs', 'rb',
  'php', 'lua', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'yaml', 'yml', 'toml', 'ini', 'cfg',
  'conf', 'env', 'vue', 'svelte', 'astro', 'dart', 'kt', 'swift', 'r', 'pl', 'ex', 'exs', 'erl', 'hs',
  'asm', 's', 'diff', 'patch', 'tex', 'rst', 'adoc', 'gitignore', 'npmrc', 'dockerfile', 'lock', 'svg'
]);
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function humanSize(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

export function imageDimensions(buf: Buffer, ext: string): string {
  try {
    if ((ext === 'png' || ext === 'ico') && buf.length > 24) {
      if (buf[0] === 0x89 && buf[1] === 0x50) return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
    }
    if (ext === 'gif' && buf.length > 10 && buf.toString('latin1', 0, 3) === 'GIF') return `${buf.readUInt16LE(6)}x${buf.readUInt16LE(8)}`;
    if ((ext === 'jpg' || ext === 'jpeg') && buf.length > 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xFF) { i++; continue; }
        const marker = buf[i + 1];
        if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2 || marker === 0xC3) {
          return `${buf.readUInt16BE(i + 7)}x${buf.readUInt16BE(i + 5)}`;
        }
        if (marker === 0xD8 || marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    if (ext === 'bmp' && buf.length > 26) return `${buf.readInt32LE(18)}x${Math.abs(buf.readInt32LE(22))}`;
  } catch { /* dimension parse is best-effort */ }
  return '';
}

// Minimal ZIP central-directory reader (docx/pptx/xlsx are zips)
export function zipListNames(buf: Buffer): string[] {
  const names: string[] = [];
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return names;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && off + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const nameLen = buf.readUInt16LE(off + 28);
    names.push(buf.toString('utf8', off + 46, off + 46 + nameLen));
    off += 46 + nameLen + buf.readUInt16LE(off + 30) + buf.readUInt16LE(off + 32);
  }
  return names;
}

export function zipReadEntry(buf: Buffer, name: string): Buffer | null {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && off + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const cmtLen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const entryName = buf.toString('utf8', off + 46, off + 46 + nameLen);
    if (entryName === name) {
      const dataStart = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
      const raw = buf.subarray(dataStart, dataStart + compSize);
      if (method === 0) return Buffer.from(raw);
      if (method === 8) { try { return zlib.inflateRawSync(raw); } catch { return null; } }
      return null;
    }
    off += 46 + nameLen + extraLen + cmtLen;
  }
  return null;
}

export function xmlToText(xml: string): string {
  return xml
    .replace(/<w:tab[^>]*\/>/g, '\t').replace(/<a:tab[^>]*\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n').replace(/<\/a:p>/g, '\n').replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function pdfExtractText(buf: Buffer): string {
  const raw = buf.toString('latin1');
  const parts: string[] = [];
  let pos = 0;
  const decodePdfStr = (s: string) => s
    .replace(/\\([nrtbf])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as any)[c])
    .replace(/\\([()\\])/g, '$1')
    .replace(/\\([0-7]{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
  const decodeHex = (h: string) => {
    const clean = h.replace(/[^0-9a-fA-F]/g, '');
    if (!clean) return '';
    const bytes: number[] = [];
    for (let i = 0; i + 1 < clean.length; i += 2) bytes.push(parseInt(clean.substr(i, 2), 16));
    if (clean.length % 2) bytes.push(parseInt(clean[clean.length - 1] + '0', 16));
    // UTF-16BE BOM
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      let out = '';
      for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
      return out;
    }
    return bytes.map(b => (b >= 32 || b === 10 || b === 13 || b === 9) ? String.fromCharCode(b) : '').join('');
  };
  while (pos < raw.length) {
    const s = raw.indexOf('stream', pos);
    if (s < 0) break;
    let ds = s + 6;
    if (raw[ds] === '\r') ds++;
    if (raw[ds] === '\n') ds++;
    const e = raw.indexOf('endstream', ds);
    if (e < 0) break;
    const bytes = Buffer.from(raw.slice(ds, e), 'latin1');
    let content = '';
    try { content = zlib.inflateSync(bytes).toString('latin1'); } catch {
      try { content = zlib.inflateRawSync(bytes).toString('latin1'); } catch { content = ''; }
    }
    if (content) {
      const isTextOp = (end: number) => /^\s*(Tj|TJ|'|")/.test(content.slice(end, end + 12));
      const literal = /\(((?:\\[\s\S]|[^\\()])*)\)/g;
      const hexStr = /<([0-9a-fA-F\s]+)>/g;
      let m: RegExpExecArray | null;
      while ((m = literal.exec(content)) !== null) if (isTextOp(m.index + m[0].length)) parts.push(decodePdfStr(m[1]));
      while ((m = hexStr.exec(content)) !== null) if (isTextOp(m.index + m[0].length)) parts.push(decodeHex(m[1]));
      // TJ arrays: pull every literal/hex string inside the brackets
      const tjArr = /\[((?:[^[\]]|\\.)*)\]\s*TJ/g;
      while ((m = tjArr.exec(content)) !== null) {
        const arr = m[1];
        let sm: RegExpExecArray | null;
        const lit2 = /\(((?:\\[\s\S]|[^\\()])*)\)/g;
        while ((sm = lit2.exec(arr)) !== null) parts.push(decodePdfStr(sm[1]));
        const hex2 = /<([0-9a-fA-F\s]+)>/g;
        while ((sm = hex2.exec(arr)) !== null) parts.push(decodeHex(sm[1]));
      }
      if (parts.length) parts.push(' ');
    }
    pos = e + 9;
  }
  return parts.join('').replace(/[ \t]{2,}/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}

export function mp4Info(buf: Buffer): { duration?: number; width?: number; height?: number } {
  let timescale = 0, duration = 0, w = 0, h = 0;
  const walk = (start: number, end: number, depth: number) => {
    let p = start;
    while (p + 8 <= end && depth < 6) {
      let size = buf.readUInt32BE(p);
      const type = buf.toString('latin1', p + 4, p + 8);
      let hdr = 8;
      if (size === 1) { if (p + 16 > end) break; size = Number(buf.readBigUInt64BE(p + 8)); hdr = 16; }
      if (size === 0) size = end - p;
      if (size < hdr || p + size > end || p + size < p) break;
      if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) walk(p + hdr, p + size, depth + 1);
      else if (type === 'mvhd') {
        const v = buf[p + hdr];
        if (v === 0) { timescale = buf.readUInt32BE(p + hdr + 12); duration = buf.readUInt32BE(p + hdr + 16); }
        else if (v === 1 && p + hdr + 32 <= end) { timescale = buf.readUInt32BE(p + hdr + 20); duration = Number(buf.readBigUInt64BE(p + hdr + 24)); }
      } else if (type === 'tkhd') {
        const tw = Math.round(buf.readInt32BE(p + size - 8) / 65536);
        const th = Math.round(buf.readInt32BE(p + size - 4) / 65536);
        if (tw > 0 && th > 0 && tw > w) { w = tw; h = th; }
      }
      p += size;
    }
  };
  try { walk(0, buf.length, 0); } catch { /* malformed box */ }
  return { duration: timescale > 0 && duration > 0 ? duration / timescale : undefined, width: w || undefined, height: h || undefined };
}

export function wavInfo(buf: Buffer): { duration?: number; sampleRate?: number; channels?: number } {
  if (buf.length < 44 || buf.toString('latin1', 0, 4) !== 'RIFF') return {};
  let p = 12, sampleRate = 0, channels = 0, byteRate = 0, dataSize = 0;
  while (p + 8 <= buf.length) {
    const id = buf.toString('latin1', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === 'fmt ' && p + 16 <= buf.length) {
      channels = buf.readUInt16LE(p + 10);
      sampleRate = buf.readUInt32LE(p + 12);
      byteRate = buf.readUInt32LE(p + 16);
    } else if (id === 'data') { dataSize = size; break; }
    p += 8 + size + (size % 2);
  }
  return {
    sampleRate: sampleRate || undefined,
    channels: channels || undefined,
    duration: byteRate > 0 && dataSize > 0 ? dataSize / byteRate : undefined
  };
}

export function mp3Info(buf: Buffer, fileSize: number): { duration?: number; bitrate?: number } {
  let p = 0;
  if (buf.length > 10 && buf.toString('latin1', 0, 3) === 'ID3') {
    p = 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f));
  }
  while (p + 4 <= Math.min(buf.length, p + 65536)) {
    if (buf[p] === 0xFF && (buf[p + 1] & 0xE0) === 0xE0) {
      const bitrateTable = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
      const br = bitrateTable[(buf[p + 2] >> 4) & 0x0F];
      if (br > 0) {
        const audioBytes = fileSize - p;
        return { bitrate: br, duration: audioBytes > 0 ? (audioBytes * 8) / (br * 1000) : undefined };
      }
    }
    p++;
  }
  return {};
}

// Split: returns extracted text + any images (data URLs) for a raw buffer
export async function extractFromBuffer(name: string, buf: Buffer): Promise<{ text: string; images: string[] }> {
  const ext = (path.extname(name).slice(1) || '').toLowerCase();
  const base = path.basename(name);
  const images: string[] = [];
  const meta = `${base} (${humanSize(buf.length)})`;

  // 1. Images → base64 data URL (vision)
  if (IMAGE_MIME[ext]) {
    if (buf.length > MAX_IMAGE_BYTES) return { text: `[Image: ${meta} — too large to attach (${humanSize(buf.length)}); view it in the Files panel.]`, images };
    const mime = ext === 'svg' ? 'image/svg+xml' : IMAGE_MIME[ext];
    const dim = imageDimensions(buf, ext);
    if (ext === 'svg') return { text: `[SVG source: ${base}]\n\`\`\`xml\n${buf.toString('utf-8').slice(0, 40000)}\n\`\`\``, images };
    images.push(`data:${mime};base64,${buf.toString('base64')}`);
    return { text: `[Attached image: ${base}${dim ? ' ' + dim : ''}, ${humanSize(buf.length)} — shown to you as an image.]`, images };
  }

  // 1b. Archives → list entries (zip) / note unsupported
  if (ext === 'zip') {
    try {
      const names = zipListNames(buf);
      if (names.length) {
        const shown = names.slice(0, 300);
        return {
          text: `[ZIP archive: ${meta} — ${names.length} entries]\n${shown.join('\n')}${names.length > 300 ? `\n[...${names.length - 300} more entries]` : ''}\n[Note: contents are not extracted. Ask the user to extract it, or use shell (Expand-Archive / tar) then file_read the inner files.]`,
          images
        };
      }
    } catch { /* fall through */ }
    return { text: `[ZIP archive: ${meta} — could not list entries (corrupt or empty).]`, images };
  }
  if (['7z', 'rar', 'tar', 'gz', 'tgz'].includes(ext)) {
    return { text: `[Archive: ${meta} — .${ext} is not parsed in-place. Extract it first (e.g. shell: tar -xf <file> or Expand-Archive), then file_read the extracted files.]`, images };
  }

  // 2. Text / code
  const looksBinary = buf.subarray(0, 8192).includes(0);
  if (TEXT_EXT.has(ext) || (!looksBinary && !VIDEO_EXT.has(ext) && !AUDIO_EXT.has(ext) && !OFFICE_EXT.has(ext) && ext !== 'pdf' && ext !== 'xlsx')) {
    if (looksBinary && TEXT_EXT.has(ext) && ext !== 'svg') {
      return { text: `[Binary file: ${meta} — not readable as text. Use FileViewer in the Files panel.]`, images };
    }
    let t = buf.toString('utf-8');
    if (t.length > 200000) t = t.slice(0, 200000) + `\n\n[...truncated at 200KB of ${buf.length} bytes]`;
    return { text: `[${base}]\n${t}`, images };
  }

  // 3. PDF
  if (ext === 'pdf') {
    const t = pdfExtractText(buf);
    if (t) return { text: `[PDF text: ${meta}]\n${t.slice(0, 200000)}`, images };
    return { text: `[PDF: ${meta} — no extractable text (likely scanned/image-based). Open it in the Files panel to view.]`, images };
  }

  // 4. DOCX / PPTX
  if (ext === 'docx' || ext === 'pptx') {
    try {
      if (ext === 'docx') {
        const xml = zipReadEntry(buf, 'word/document.xml');
        if (xml) return { text: `[DOCX: ${meta}]\n${xmlToText(xml.toString('utf-8')).slice(0, 200000)}`, images };
      } else {
        const names = zipListNames(buf).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
          .sort((a, b) => (parseInt(a.match(/(\d+)/)![1]) || 0) - (parseInt(b.match(/(\d+)/)![1]) || 0));
        const out: string[] = [];
        for (const n of names) {
          const xml = zipReadEntry(buf, n);
          if (xml) out.push(`--- ${path.basename(n)} ---\n${xmlToText(xml.toString('utf-8'))}`);
        }
        if (out.length) return { text: `[PPTX: ${meta}]\n${out.join('\n\n').slice(0, 200000)}`, images };
      }
    } catch { /* fall through to note */ }
    return { text: `[${ext.toUpperCase()}: ${meta} — could not extract text. Open it in the Files panel.]`, images };
  }

  // 5. XLSX
  if (ext === 'xlsx') {
    try {
      const ExcelJS = require('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      const out: string[] = [];
      wb.eachSheet((sheet: any) => {
        out.push(`--- Sheet: ${sheet.name} ---`);
        let rows = 0;
        sheet.eachRow({ includeEmpty: false }, (row: any) => {
          if (rows++ >= 500) return;
          out.push(row.values ? row.values.slice(1).map((v: any) => v == null ? '' : String(v)).join('\t') : '');
        });
      });
      if (out.length) return { text: `[XLSX: ${meta}]\n${out.join('\n').slice(0, 200000)}`, images };
    } catch { /* fall through */ }
    return { text: `[XLSX: ${meta} — could not extract cells.]`, images };
  }

  // 6. Legacy office
  if (OFFICE_EXT.has(ext)) {
    return { text: `[${ext.toUpperCase()}: ${meta} — legacy binary format, text extraction unsupported. Convert to ${ext === 'xls' ? 'xlsx' : ext === 'doc' ? 'docx' : 'pptx'} or open in the Files panel.]`, images };
  }

  // 7. Video
  if (VIDEO_EXT.has(ext)) {
    if (['mp4', 'mov', 'm4v'].includes(ext)) {
      const info = mp4Info(buf.subarray(0, Math.min(buf.length, 4 * 1024 * 1024)));
      const bits = [
        info.duration ? `duration ${info.duration.toFixed(1)}s` : '',
        info.width ? `resolution ${info.width}x${info.height}` : ''
      ].filter(Boolean).join(', ');
      return { text: `[Video: ${base}${bits ? ' — ' + bits : ''}, ${humanSize(buf.length)}, format .${ext}. No frame extraction available (ffmpeg not installed) — metadata only.]`, images };
    }
    return { text: `[Video: ${meta} — format .${ext}, metadata only (no parser for this container; ffmpeg not installed).]`, images };
  }

  // 8. Audio
  if (AUDIO_EXT.has(ext)) {
    if (ext === 'wav') {
      const info = wavInfo(buf);
      const bits = [info.duration ? `duration ${info.duration.toFixed(1)}s` : '', info.sampleRate ? `${info.sampleRate}Hz` : '', info.channels ? `${info.channels}ch` : ''].filter(Boolean).join(', ');
      return { text: `[Audio: ${base}${bits ? ' — ' + bits : ''}, ${humanSize(buf.length)}]`, images };
    }
    if (ext === 'mp3') {
      const info = mp3Info(buf, buf.length);
      const bits = [info.duration ? `duration ${info.duration.toFixed(1)}s` : '', info.bitrate ? `${info.bitrate}kbps` : ''].filter(Boolean).join(', ');
      return { text: `[Audio: ${base}${bits ? ' — ' + bits : ''}, ${humanSize(buf.length)}]`, images };
    }
    return { text: `[Audio: ${meta} — format .${ext}, metadata only.]`, images };
  }

  // 9. Unknown binary → hex preview
  const head = buf.subarray(0, 256);
  const hex: string[] = [];
  for (let i = 0; i < head.length; i += 16) {
    const slice = head.subarray(i, i + 16);
    hex.push(`${i.toString(16).padStart(4, '0')}  ${[...slice].map(b => b.toString(16).padStart(2, '0')).join(' ')}  ${[...slice].map(b => (b >= 32 && b < 127) ? String.fromCharCode(b) : '.').join('')}`);
  }
  return { text: `[Binary file: ${meta} — ${hex.length ? 'first bytes (hex):\n' + hex.join('\n') : 'empty'}]`, images };
}

// Path-based read used by the file_read tool (and attachments fallback)
export async function readAnyFile(fp: string, maxChars = 100000): Promise<{ text: string; images: string[] }> {
  try {
    const r = wsResolve(fp);
    if (!fs.existsSync(r)) return { text: 'File not found: ' + fp, images: [] };
    if (fs.statSync(r).isDirectory()) {
      // Agents routinely probe a path with file_read before file_list - hand
      // them the listing instead of a dead end that burns a whole round.
      try {
        const items = fs.readdirSync(r, { withFileTypes: true });
        const CAP = 500;
        const lines = items.slice(0, CAP)
          .map(i => (i.isDirectory() ? '[DIR] ' : '      ') + i.name);
        if (items.length > CAP) lines.push(`… ${items.length - CAP} more entries (of ${items.length})`);
        return {
          text: `${fp} is a directory, not a file.\nUse file_read <file> for contents. Listing (${items.length}):\n${lines.join('\n')}`,
          images: [],
        };
      } catch {
        return { text: 'Is directory: ' + fp, images: [] };
      }
    }
    const st = fs.statSync(r);
    if (st.size > 60 * 1024 * 1024) return { text: `[File too large to read: ${fp} (${humanSize(st.size)})]`, images: [] };
    const out = await extractFromBuffer(path.basename(r), fs.readFileSync(r));
    if (out.text.length > maxChars && out.images.length === 0) {
      out.text = out.text.slice(0, maxChars) + `\n\n[...truncated at ${maxChars} chars]`;
    }
    return out;
  } catch (e: any) { return { text: 'Error: ' + e.message, images: [] }; }
}
