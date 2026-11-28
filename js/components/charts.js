import { escapeHtml } from '../core/utils.js';

/**
 * Pure SVG Donut Chart (no external libraries).
 */
export function renderDonutChart({ title, segments, centerLabel, centerValue }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const size = 160;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const arcs = total > 0
    ? segments.map((seg) => {
        const fraction = seg.value / total;
        const dash = fraction * circumference;
        const gap = circumference - dash;
        const arc = `
          <circle
            cx="${size / 2}" cy="${size / 2}" r="${radius}"
            fill="transparent"
            stroke="${seg.color}"
            stroke-width="${strokeWidth}"
            stroke-dasharray="${dash} ${gap}"
            stroke-dashoffset="${-offset}"
            transform="rotate(-90 ${size / 2} ${size / 2})"
          >
            <title>${escapeHtml(seg.label)}: ${seg.value}</title>
          </circle>
        `;
        offset += dash;
        return arc;
      }).join('')
    : `<circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="transparent" stroke="#E2E8F0" stroke-width="${strokeWidth}" />`;

  const legend = segments
    .map(
      (seg) => `
      <div class="flex items-center justify-between gap-2 text-sm">
        <span class="flex items-center gap-2">
          <span style="width:10px;height:10px;border-radius:3px;background:${seg.color};display:inline-block;"></span>
          <span class="text-secondary">${escapeHtml(seg.label)}</span>
        </span>
        <strong>${seg.value} (${total ? Math.round((seg.value / total) * 100) : 0}%)</strong>
      </div>
    `
    )
    .join('');

  return `
    <div class="card">
      <h3 class="card-title mb-3">${escapeHtml(title)}</h3>
      <div class="flex items-center gap-4 flex-wrap">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${escapeHtml(title)}">
          ${arcs}
          <text x="50%" y="47%" text-anchor="middle" font-size="20" font-weight="800" fill="#0F172A">${escapeHtml(centerValue)}</text>
          <text x="50%" y="63%" text-anchor="middle" font-size="11" fill="#64748B">${escapeHtml(centerLabel)}</text>
        </svg>
        <div class="flex flex-col gap-2" style="flex:1;min-width:160px;">
          ${legend}
        </div>
      </div>
    </div>
  `;
}

/**
 * Pure SVG / CSS Horizontal Bar Chart.
 */
export function renderHorizontalBarChart({ title, items, unit = '' }) {
  const maxVal = Math.max(1, ...items.map((i) => i.total || i.value || 0));

  const rows = items.length
    ? items
        .map((item) => {
          const val = item.value || 0;
          const total = item.total || maxVal;
          const pct = Math.min(100, Math.round((val / total) * 100));
          const displayRight = item.total !== undefined ? `${val}/${item.total} ${unit}` : `${val} ${unit}`;
          return `
            <div class="mb-3">
              <div class="flex justify-between text-sm mb-1">
                <span class="font-semibold">${escapeHtml(item.label)}</span>
                <span class="text-secondary">${escapeHtml(displayRight.trim())} (${pct}%)</span>
              </div>
              <svg width="100%" height="12" role="img" aria-label="${escapeHtml(item.label)}: ${val}">
                <rect x="0" y="0" width="100%" height="12" rx="6" fill="#F1F5F9" />
                <rect x="0" y="0" width="${pct}%" height="12" rx="6" fill="${item.color || '#6366F1'}" />
              </svg>
            </div>
          `;
        })
        .join('')
    : '<p class="text-muted text-sm mb-0">Chưa có dữ liệu thống kê cho bộ lọc hiện tại.</p>';

  return `
    <div class="card">
      <h3 class="card-title mb-3">${escapeHtml(title)}</h3>
      ${rows}
    </div>
  `;
}

