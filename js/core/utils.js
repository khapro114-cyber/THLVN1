/**
 * Shared pure utility helpers: string normalization, similarity, formatting,
 * HTML escaping, File API validation, and CSV export.
 */

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function normalizeVi(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'va', 'cua', 'cho', 'tai', 'trong', 'tren', 've', 'bang', 'tu', 'voi',
  'xay', 'dung', 'he', 'thong', 'ung', 'nghien', 'cuu', 'phat', 'trien',
  'mo', 'hinh', 'de', 'tai', 'khoa', 'luan', 'tot', 'nghiep', 'bang', 'su', 'dung'
]);

function tokenizeMeaningful(str) {
  const norm = normalizeVi(str);
  if (!norm) return [];
  return norm.split(' ').filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Computes duplicate similarity percentage (0..100) between two theses
 * using title tokens, field match, and keyword overlap.
 */
export function computeThesisSimilarity(candidate, existing) {
  const titleA = normalizeVi(candidate.title);
  const titleB = normalizeVi(existing.title);
  if (!titleA || !titleB) return { exactTitle: false, score: 0 };

  if (titleA === titleB) {
    return { exactTitle: true, score: 100 };
  }

  const tokensA = new Set(tokenizeMeaningful(candidate.title));
  const tokensB = new Set(tokenizeMeaningful(existing.title));
  const unionTitle = new Set([...tokensA, ...tokensB]);
  let interTitle = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) interTitle += 1;
  });
  const titleJaccard = unionTitle.size ? interTitle / unionTitle.size : 0;

  const kwA = new Set((candidate.keywords || []).map(normalizeVi).filter(Boolean));
  const kwB = new Set((existing.keywords || []).map(normalizeVi).filter(Boolean));
  const unionKw = new Set([...kwA, ...kwB]);
  let interKw = 0;
  kwA.forEach((k) => {
    if (kwB.has(k)) interKw += 1;
  });
  const kwJaccard = unionKw.size ? interKw / unionKw.size : 0;

  const sameField = normalizeVi(candidate.field) === normalizeVi(existing.field) ? 1 : 0;

  // Weighted composite percentage
  const score = Math.round((titleJaccard * 0.65 + kwJaccard * 0.2 + sameField * 0.15) * 100);
  return { exactTitle: false, score: Math.min(99, score) };
}

export function formatDateTime(isoStr) {
  if (!isoStr) return 'Chưa xác định';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(isoStr) {
  if (!isoStr) return 'Chưa xác định';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ALLOWED_EXTENSIONS = ['.doc', '.docx', '.pdf', '.zip'];

export function validateUploadFile(file, allowedExts = ALLOWED_EXTENSIONS, maxSizeMB = 25) {
  if (!file) return { valid: false, message: 'Chưa chọn tệp.' };
  const name = (file.name || '').toLowerCase();
  const hasValidExt = allowedExts.some((ext) => name.endsWith(ext));
  if (!hasValidExt) {
    return {
      valid: false,
      message: `Định dạng tệp không hợp lệ. Chỉ chấp nhận: ${allowedExts.join(', ').toUpperCase()}.`,
    };
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    return {
      valid: false,
      message: `Dung lượng tệp vượt quá giới hạn ${maxSizeMB} MB.`,
    };
  }
  return { valid: true };
}

export function validateHttpUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function readFileAsSmallPreview(file) {
  return new Promise((resolve) => {
    // Store small files (<= 300KB) as Data URL so demo downloads/previews persist in LocalStorage safely
    if (!file || file.size > 300 * 1024) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    const s = val === null || val === undefined ? '' : String(val);
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextOrDataUrl(filename, dataUrl, fallbackSummary = '') {
  if (dataUrl) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }
  const blob = new Blob(
    [`[QNU THESIS DEMO FILE]\nTên tệp: ${filename}\nThông tin: ${fallbackSummary}\n`],
    { type: 'text/plain;charset=utf-8;' }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

