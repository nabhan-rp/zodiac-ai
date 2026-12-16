import zlib from 'node:zlib';

export const ALLOWED_DOCUMENT_TYPES: Record<string, { ext: string; label: string; isOfficeZip: boolean; isPlainText: boolean }> = {
  'application/pdf': { ext: '.pdf', label: 'PDF', isOfficeZip: false, isPlainText: false },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: '.docx',
    label: 'Word (.docx)',
    isOfficeZip: true,
    isPlainText: false,
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: '.xlsx',
    label: 'Excel (.xlsx)',
    isOfficeZip: true,
    isPlainText: false,
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    ext: '.pptx',
    label: 'PowerPoint (.pptx)',
    isOfficeZip: true,
    isPlainText: false,
  },
  'text/plain': { ext: '.txt', label: 'Teks (.txt)', isOfficeZip: false, isPlainText: true },
  'text/markdown': { ext: '.md', label: 'Markdown (.md)', isOfficeZip: false, isPlainText: true },
  'text/csv': { ext: '.csv', label: 'CSV (.csv)', isOfficeZip: false, isPlainText: true },
  'application/json': { ext: '.json', label: 'JSON (.json)', isOfficeZip: false, isPlainText: true },
};

const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
};

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export function resolveSafeMimeType(fileName: string, providedMime?: string): string | null {
  const lowerName = fileName.trim().toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';
  const fromExt = EXT_TO_MIME[ext];
  if (fromExt) return fromExt;
  if (providedMime && ALLOWED_DOCUMENT_TYPES[providedMime]) {
    return providedMime;
  }
  return null;
}

/**
 * Lightweight zero-dependency reader for Office Open XML (.docx, .xlsx, .pptx)
 * ZIP central directory entries, used strictly as fallback text extraction if
 * upstream document binary parsing is unavailable for a specific Office MIME.
 */
export function extractTextFromOfficeZipBuffer(buffer: Buffer): string {
  const texts: string[] = [];
  let offset = 0;

  while (offset + 30 < buffer.length) {
    // Local file header signature: 0x04034b50
    if (
      buffer[offset] !== 0x50 ||
      buffer[offset + 1] !== 0x4b ||
      buffer[offset + 2] !== 0x03 ||
      buffer[offset + 3] !== 0x04
    ) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    const entryName = buffer.subarray(nameStart, nameStart + fileNameLen).toString('utf-8');

    if (compressedSize > 0 && dataStart + compressedSize <= buffer.length) {
      const isInterestingXml =
        entryName === 'word/document.xml' ||
        entryName === 'xl/sharedStrings.xml' ||
        /^xl\/worksheets\/sheet\d+\.xml$/i.test(entryName) ||
        /^ppt\/slides\/slide\d+\.xml$/i.test(entryName);

      if (isInterestingXml) {
        try {
          const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);
          const xmlBuf =
            compressionMethod === 8 ? zlib.inflateRawSync(rawSlice) : compressionMethod === 0 ? rawSlice : null;
          if (xmlBuf) {
            const xml = xmlBuf.toString('utf-8');
            const stripped = xml
              .replace(/<w:p[^>]*>/g, '\n')
              .replace(/<a:p[^>]*>/g, '\n')
              .replace(/<row[^>]*>/g, '\n')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&amp;/g, '&')
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&quot;/g, '"')
              .replace(/&#39;/g, "'")
              .replace(/[ \t]+/g, ' ')
              .replace(/\n\s+/g, '\n')
              .trim();
            if (stripped) {
              texts.push(stripped);
            }
          }
        } catch {
          // Skip malformed/encrypted zip entry safely
        }
      }
      offset = dataStart + compressedSize;
    } else {
      break;
    }
  }

  return texts.join('\n\n').slice(0, 60000);
}

export function extractOfficeDocumentText(bytes: Uint8Array, _fileName?: string): string {
  void _fileName;
  return extractTextFromOfficeZipBuffer(Buffer.from(bytes));
}

