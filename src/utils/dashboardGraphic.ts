import { formatRupiah } from './formatters';

export interface GraphicKpiItem {
  label: string;
  value: string;
  sublabel?: string;
  accent?: 'emerald' | 'teal' | 'sky' | 'amber' | 'slate';
}

export interface GraphicHorizontalBarItem {
  label: string;
  sublabel?: string;
  value: number;
  valueText: string;
  secondaryText?: string;
  color?: string;
}

export interface GraphicDonutSegment {
  label: string;
  value: number;
  valueText: string;
  sublabel?: string;
  color: string;
}

export interface GraphicGrowthPoint {
  shortLabel: string;
  fullLabel: string;
  donaturBaru: number;
  kumulatifTotal: number;
}

export interface GraphicFinancePoint {
  shortLabel: string;
  fullLabel: string;
  komitmenAktifRp: number;
  danaValidRp: number;
  danaPendingRp: number;
  danaTambahanValidRp: number;
  isSelected?: boolean;
}

export interface GraphicRatioBar {
  label: string;
  pct: number;
  rightLabel: string;
  detail: string;
  color: string;
}

export interface GraphicBaseSpec {
  brandName: string;
  title: string;
  subtitle: string;
  filterBadge?: string;
  kpis?: GraphicKpiItem[];
  footerNote?: string;
}

export type DashboardGraphicSpec =
  | (GraphicBaseSpec & {
      kind: 'growth';
      points: GraphicGrowthPoint[];
      leftAxisLabel: string;
      rightAxisLabel: string;
      highlightNote?: string;
      valueFormat?: 'count' | 'currency';
    })
  | (GraphicBaseSpec & {
      kind: 'finance';
      points: GraphicFinancePoint[];
      ratios?: GraphicRatioBar[];
    })
  | (GraphicBaseSpec & {
      kind: 'horizontalBars';
      sectionHeading?: string;
      items: GraphicHorizontalBarItem[];
      emptyText?: string;
    })
  | (GraphicBaseSpec & {
      kind: 'donutBreakdown';
      centerTitle: string;
      centerValue: string;
      centerSublabel?: string;
      segments: GraphicDonutSegment[];
      extraBarsHeading?: string;
      extraBars?: GraphicHorizontalBarItem[];
    })
  | (GraphicBaseSpec & {
      kind: 'executiveAll';
      growthTitle: string;
      growthPoints: GraphicGrowthPoint[];
      financeTitle: string;
      financePoints: GraphicFinancePoint[];
      topNominalTitle: string;
      topNominalItems: GraphicHorizontalBarItem[];
      topWilayahTitle: string;
      topWilayahItems: GraphicHorizontalBarItem[];
    });

export interface DashboardReportBundle {
  title: string;
  fileName: string;
  messageText: string;
  graphicSpec: DashboardGraphicSpec;
}

const ACCENT_HEX: Record<NonNullable<GraphicKpiItem['accent']>, string> = {
  emerald: '#059669',
  teal: '#0D9488',
  sky: '#0284C7',
  amber: '#D97706',
  slate: '#475569',
};

const FONT_FAMILY =
  "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

export function formatNowIndoStamp(): string {
  const now = new Date();
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getDate())} ${months[now.getMonth()]} ${now.getFullYear()}, ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function sanitizeReportFileName(raw: string): string {
  const clean = String(raw || 'Grafik_DAIKITA')
    .replace(/\.png$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${clean || 'Grafik_DAIKITA'}.png`;
}

function formatCompactRpGraphic(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}rb`;
  }
  return String(Math.round(value));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const str = String(text || '');
  if (ctx.measureText(str).width <= maxWidth) return str;
  let lo = 0;
  let hi = str.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${str.slice(0, mid)}…`).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${str.slice(0, lo)}…` : '…';
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = [current, ...words.slice(i + 1)].join(' ');
        lines.push(truncateText(ctx, rest, maxWidth));
        return lines;
      }
    }
  }
  lines.push(truncateText(ctx, current, maxWidth));
  return lines;
}

function computeCanvasHeight(spec: DashboardGraphicSpec): number {
  const headerH = 148;
  const kpiH = spec.kpis && spec.kpis.length > 0 ? 114 : 0;
  const footerH = 56;
  const topBottomPad = 48;

  switch (spec.kind) {
    case 'growth':
      return headerH + kpiH + 410 + footerH + topBottomPad;
    case 'finance': {
      const ratioExtra = spec.ratios && spec.ratios.length > 0 ? 112 : 0;
      return headerH + kpiH + 390 + ratioExtra + footerH + topBottomPad;
    }
    case 'horizontalBars': {
      const rowCount = Math.max(1, Math.min(spec.items.length, 16));
      const rowH = 52;
      const bodyH = 62 + rowCount * rowH + 24;
      return headerH + kpiH + Math.max(260, bodyH) + footerH + topBottomPad;
    }
    case 'donutBreakdown': {
      const segRows = Math.max(3, spec.segments.length);
      const donutAreaH = Math.max(300, 44 + segRows * 60);
      const extraH =
        spec.extraBars && spec.extraBars.length > 0
          ? 56 + spec.extraBars.length * 46 + 16
          : 0;
      return headerH + kpiH + donutAreaH + extraH + footerH + topBottomPad;
    }
    case 'executiveAll':
      return headerH + kpiH + 650 + footerH + topBottomPad;
  }
}

function drawGrowthChartBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  points: GraphicGrowthPoint[],
  leftAxisLabel: string,
  rightAxisLabel: string,
  highlightNote?: string,
  valueFormat: 'count' | 'currency' = 'count'
): void {
  drawRoundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Legend row
  ctx.font = `600 13px ${FONT_FAMILY}`;
  ctx.fillStyle = '#059669';
  drawRoundedRect(ctx, x + 24, y + 20, 14, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'left';
  ctx.fillText(leftAxisLabel, x + 46, y + 32);

  const leftLegW = ctx.measureText(leftAxisLabel).width;
  const secondX = x + 70 + leftLegW;
  ctx.strokeStyle = '#0284C7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(secondX, y + 27);
  ctx.lineTo(secondX + 20, y + 27);
  ctx.stroke();
  ctx.fillStyle = '#0284C7';
  ctx.beginPath();
  ctx.arc(secondX + 10, y + 27, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.fillText(rightAxisLabel, secondX + 28, y + 32);

  if (highlightNote) {
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F766E';
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(ctx, highlightNote, 380), x + w - 24, y + 32);
    ctx.textAlign = 'left';
  }

  if (points.length === 0) {
    ctx.font = `600 15px ${FONT_FAMILY}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada data pada rentang periode ini.', x + w / 2, y + h / 2);
    ctx.textAlign = 'left';
    return;
  }

  const isCurrency = valueFormat === 'currency';
  const padL = isCurrency ? 68 : 62;
  const padR = isCurrency ? 72 : 64;
  const padT = 62;
  const padB = 46;
  const plotX = x + padL;
  const plotY = y + padT;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxNew = Math.max(isCurrency ? 100000 : 4, ...points.map((p) => p.donaturBaru));
  const cumVals = points.map((p) => p.kumulatifTotal);
  const maxCumRaw = Math.max(isCurrency ? 100000 : 5, ...cumVals);
  const minCumRaw = Math.min(...cumVals);
  const minCum = minCumRaw > (isCurrency ? 100000 : 10) ? Math.max(0, Math.floor(minCumRaw * 0.9)) : 0;
  const maxCum = Math.max(minCum + (isCurrency ? 50000 : 5), maxCumRaw);

  // Horizontal grid lines + axis labels
  [0, 0.25, 0.5, 0.75, 1].forEach((tick) => {
    const gy = plotY + plotH - tick * plotH;
    ctx.save();
    ctx.strokeStyle = tick === 0 ? '#CBD5E1' : '#E2E8F0';
    ctx.lineWidth = tick === 0 ? 1.5 : 1;
    if (tick !== 0) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
    ctx.restore();

    const leftVal = Math.round(maxNew * tick);
    const rightVal = Math.round(minCum + (maxCum - minCum) * tick);
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    ctx.fillText(isCurrency ? formatCompactRpGraphic(leftVal) : String(leftVal), plotX - 10, gy + 4);

    ctx.fillStyle = '#0284C7';
    ctx.textAlign = 'left';
    ctx.fillText(isCurrency ? formatCompactRpGraphic(rightVal) : String(rightVal), plotX + plotW + 10, gy + 4);
  });

  const groupW = plotW / Math.max(points.length, 1);
  const labelStep = points.length > 22 ? 3 : points.length > 14 ? 2 : 1;

  // Bars
  points.forEach((p, i) => {
    const gx = plotX + i * groupW;
    const barW = Math.max(8, Math.min(36, groupW * 0.56));
    const barX = gx + (groupW - barW) / 2;
    const hBar = (p.donaturBaru / maxNew) * plotH;
    const barY = plotY + plotH - hBar;

    if (p.donaturBaru > 0) {
      const grad = ctx.createLinearGradient(barX, barY, barX, plotY + plotH);
      grad.addColorStop(0, '#10B981');
      grad.addColorStop(1, '#059669');
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, barX, barY, barW, Math.max(4, hBar), 5);
      ctx.fill();

      if (points.length <= 16) {
        ctx.font = `700 11px ${FONT_FAMILY}`;
        ctx.fillStyle = '#065F46';
        ctx.textAlign = 'center';
        const topBarLabel = isCurrency ? formatCompactRpGraphic(p.donaturBaru) : `+${p.donaturBaru}`;
        ctx.fillText(topBarLabel, gx + groupW / 2, Math.max(plotY + 12, barY - 6));
      }
    }

    const showLabel = i === 0 || i === points.length - 1 || i % labelStep === 0;
    if (showLabel) {
      ctx.font = `600 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText(p.shortLabel, gx + groupW / 2, plotY + plotH + 22);
    }
  });

  // Cumulative line
  if (points.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      const cx = plotX + i * groupW + groupW / 2;
      const ratio = (p.kumulatifTotal - minCum) / Math.max(1, maxCum - minCum);
      const cy = plotY + plotH - ratio * plotH;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Cumulative dots
  points.forEach((p, i) => {
    if (points.length > 20 && i !== 0 && i !== points.length - 1 && i % 2 !== 0) return;
    const cx = plotX + i * groupW + groupW / 2;
    const ratio = (p.kumulatifTotal - minCum) / Math.max(1, maxCum - minCum);
    const cy = plotY + plotH - ratio * plotH;

    ctx.fillStyle = '#0284C7';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.textAlign = 'left';
}

function drawFinanceChartBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  points: GraphicFinancePoint[]
): void {
  drawRoundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Legend
  const legends = [
    { label: 'Komitmen Aktif', color: '#CBD5E1' },
    { label: 'Dana Valid', color: '#10B981' },
    { label: 'Pending', color: '#F59E0B' },
    { label: 'Umum & Insidentil', color: '#0EA5E9' },
  ];
  let legX = x + 24;
  ctx.font = `600 12px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  legends.forEach((leg) => {
    ctx.fillStyle = leg.color;
    drawRoundedRect(ctx, legX, y + 20, 13, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillText(leg.label, legX + 19, y + 31);
    legX += ctx.measureText(leg.label).width + 40;
  });

  if (points.length === 0) {
    ctx.font = `600 15px ${FONT_FAMILY}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.fillText('Belum ada data arus dana pada periode ini.', x + w / 2, y + h / 2);
    ctx.textAlign = 'left';
    return;
  }

  const padL = 74;
  const padR = 24;
  const padT = 62;
  const padB = 46;
  const plotX = x + padL;
  const plotY = y + padT;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  let maxVal = 100_000;
  points.forEach((p) => {
    maxVal = Math.max(
      maxVal,
      p.komitmenAktifRp,
      p.danaValidRp + p.danaPendingRp,
      p.danaTambahanValidRp
    );
  });

  [0, 0.25, 0.5, 0.75, 1].forEach((tick) => {
    const gy = plotY + plotH - tick * plotH;
    ctx.save();
    ctx.strokeStyle = tick === 0 ? '#CBD5E1' : '#E2E8F0';
    ctx.lineWidth = tick === 0 ? 1.5 : 1;
    if (tick !== 0) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(plotX, gy);
    ctx.lineTo(plotX + plotW, gy);
    ctx.stroke();
    ctx.restore();

    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompactRpGraphic(maxVal * tick), plotX - 10, gy + 4);
  });

  const groupW = plotW / Math.max(points.length, 1);

  points.forEach((p, i) => {
    const gx = plotX + i * groupW;
    const innerPad = Math.max(6, groupW * 0.14);
    const usableW = Math.max(18, groupW - innerPad * 2);
    const gap = 4;
    const barW = Math.max(6, Math.min(24, (usableW - gap * 2) / 3));
    const totalBarsW = barW * 3 + gap * 2;
    const startX = gx + (groupW - totalBarsW) / 2;

    if (p.isSelected) {
      drawRoundedRect(ctx, gx + 4, plotY - 8, groupW - 8, plotH + 14, 10);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const hKom = (p.komitmenAktifRp / maxVal) * plotH;
    const hVal = (p.danaValidRp / maxVal) * plotH;
    const hPend = (p.danaPendingRp / maxVal) * plotH;
    const hTamb = (p.danaTambahanValidRp / maxVal) * plotH;

    // Bar 1: Komitmen
    ctx.fillStyle = '#CBD5E1';
    drawRoundedRect(ctx, startX, plotY + plotH - Math.max(3, hKom), barW, Math.max(3, hKom), 4);
    ctx.fill();

    // Bar 2: Dana Valid (+ stacked Pending)
    if (p.danaValidRp > 0) {
      ctx.fillStyle = '#10B981';
      drawRoundedRect(
        ctx,
        startX + barW + gap,
        plotY + plotH - Math.max(3, hVal),
        barW,
        Math.max(3, hVal),
        4
      );
      ctx.fill();
    }
    if (p.danaPendingRp > 0) {
      ctx.fillStyle = '#F59E0B';
      drawRoundedRect(
        ctx,
        startX + barW + gap,
        plotY + plotH - hVal - Math.max(3, hPend),
        barW,
        Math.max(3, hPend),
        3
      );
      ctx.fill();
    }

    // Bar 3: Umum & Insidentil
    if (p.danaTambahanValidRp > 0) {
      ctx.fillStyle = '#0EA5E9';
      drawRoundedRect(
        ctx,
        startX + (barW + gap) * 2,
        plotY + plotH - Math.max(3, hTamb),
        barW,
        Math.max(3, hTamb),
        4
      );
      ctx.fill();
    }

    ctx.font = `${p.isSelected ? '700' : '600'} 12px ${FONT_FAMILY}`;
    ctx.fillStyle = p.isSelected ? '#047857' : '#475569';
    ctx.textAlign = 'center';
    ctx.fillText(p.shortLabel, gx + groupW / 2, plotY + plotH + 22);
  });

  ctx.textAlign = 'left';
}

function drawHorizontalBarsBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  items: GraphicHorizontalBarItem[],
  heading?: string,
  emptyText?: string
): void {
  drawRoundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let curY = y + 24;
  if (heading) {
    ctx.font = `700 15px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, heading, w - 48), x + 24, curY + 12);
    curY += 32;
  }

  const visibleItems = items.slice(0, 16);
  if (visibleItems.length === 0) {
    ctx.font = `600 14px ${FONT_FAMILY}`;
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'center';
    ctx.fillText(emptyText || 'Belum ada data untuk ditampilkan.', x + w / 2, y + h / 2);
    ctx.textAlign = 'left';
    return;
  }

  const maxVal = Math.max(1, ...visibleItems.map((it) => it.value));
  const rowH = Math.min(52, (y + h - curY - 16) / visibleItems.length);
  const labelW = Math.min(270, w * 0.3);
  const valueColW = Math.min(250, w * 0.28);
  const barX = x + 24 + labelW + 14;
  const barW = Math.max(100, w - 48 - labelW - valueColW - 28);

  visibleItems.forEach((item, idx) => {
    const ry = curY + idx * rowH;

    if (idx % 2 === 1) {
      drawRoundedRect(ctx, x + 14, ry + 2, w - 28, rowH - 4, 10);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
    }

    // Label & sublabel
    ctx.textAlign = 'left';
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    const labelY = item.sublabel ? ry + rowH * 0.42 : ry + rowH * 0.57;
    ctx.fillText(truncateText(ctx, item.label, labelW), x + 24, labelY);

    if (item.sublabel) {
      ctx.font = `500 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(truncateText(ctx, item.sublabel, labelW), x + 24, ry + rowH * 0.76);
    }

    // Bar track
    const trackH = 14;
    const trackY = ry + (rowH - trackH) / 2;
    drawRoundedRect(ctx, barX, trackY, barW, trackH, 7);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();

    const fillW = item.value > 0 ? Math.max(10, (item.value / maxVal) * barW) : 0;
    if (fillW > 0) {
      drawRoundedRect(ctx, barX, trackY, fillW, trackH, 7);
      ctx.fillStyle = item.color || '#10B981';
      ctx.fill();
    }

    // Value text
    ctx.textAlign = 'right';
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#065F46';
    const valY = item.secondaryText ? ry + rowH * 0.43 : ry + rowH * 0.57;
    ctx.fillText(truncateText(ctx, item.valueText, valueColW), x + w - 24, valY);

    if (item.secondaryText) {
      ctx.font = `600 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(truncateText(ctx, item.secondaryText, valueColW), x + w - 24, ry + rowH * 0.77);
    }
  });

  ctx.textAlign = 'left';
}

function drawDonutBreakdownBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  centerTitle: string,
  centerValue: string,
  centerSublabel: string | undefined,
  segments: GraphicDonutSegment[]
): void {
  drawRoundedRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const donutCx = x + 195;
  const donutCy = y + h / 2;
  const outerR = Math.min(118, h * 0.38);
  const innerR = outerR * 0.64;

  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value), 0);

  if (total <= 0) {
    ctx.beginPath();
    ctx.arc(donutCx, donutCy, outerR, 0, Math.PI * 2);
    ctx.arc(donutCx, donutCy, innerR, 0, Math.PI * 2, true);
    ctx.fillStyle = '#E2E8F0';
    ctx.fill();
  } else {
    let startAngle = -Math.PI / 2;
    segments.forEach((seg) => {
      const val = Math.max(0, seg.value);
      if (val <= 0) return;
      const sweep = (val / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(donutCx, donutCy, outerR, startAngle, startAngle + sweep);
      ctx.arc(donutCx, donutCy, innerR, startAngle + sweep, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      startAngle += sweep;
    });
  }

  // Center text
  ctx.textAlign = 'center';
  ctx.font = `600 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(truncateText(ctx, centerTitle, innerR * 1.75), donutCx, donutCy - 18);

  ctx.font = `800 22px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0F172A';
  ctx.fillText(truncateText(ctx, centerValue, innerR * 1.85), donutCx, donutCy + 8);

  if (centerSublabel) {
    ctx.font = `600 11px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F766E';
    ctx.fillText(truncateText(ctx, centerSublabel, innerR * 1.8), donutCx, donutCy + 28);
  }

  // Right side segment list
  const listX = x + 380;
  const listW = w - 408;
  const rowH = Math.min(58, (h - 44) / Math.max(1, segments.length));
  const startY = y + (h - rowH * segments.length) / 2;

  segments.forEach((seg, i) => {
    const ry = startY + i * rowH;
    const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 1000) / 10 : 0;

    drawRoundedRect(ctx, listX, ry + 4, listW, rowH - 8, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Swatch
    drawRoundedRect(ctx, listX + 14, ry + (rowH - 16) / 2, 16, 16, 4);
    ctx.fillStyle = seg.color;
    ctx.fill();

    // Label
    ctx.textAlign = 'left';
    ctx.font = `700 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    const lblY = seg.sublabel ? ry + rowH * 0.44 : ry + rowH * 0.57;
    ctx.fillText(truncateText(ctx, seg.label, listW - 230), listX + 40, lblY);

    if (seg.sublabel) {
      ctx.font = `500 11px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(truncateText(ctx, seg.sublabel, listW - 230), listX + 40, ry + rowH * 0.77);
    }

    // Value + Pct
    ctx.textAlign = 'right';
    ctx.font = `700 14px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F172A';
    ctx.fillText(seg.valueText, listX + listW - 16, ry + rowH * 0.46);

    ctx.font = `700 11px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0F766E';
    ctx.fillText(`${pct.toFixed(1)}%`, listX + listW - 16, ry + rowH * 0.77);
  });

  ctx.textAlign = 'left';
}

export function renderDashboardGraphicPng(spec: DashboardGraphicSpec): string {
  const width = 1200;
  const height = computeCanvasHeight(spec);
  const dpr = 1.5;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung pembuatan gambar Canvas.');
  }

  ctx.scale(dpr, dpr);

  // Page Background
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, width, height);

  // Header Banner
  const headerH = 148;
  const headerGrad = ctx.createLinearGradient(0, 0, width, headerH);
  headerGrad.addColorStop(0, '#064E3B');
  headerGrad.addColorStop(0.55, '#0F766E');
  headerGrad.addColorStop(1, '#0369A1');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, headerH);

  // Subtle decorative circles in header
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(width - 90, 28, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width - 240, 145, 76, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Brand top-left & Stamp top-right
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.fillStyle = '#A7F3D0';
  ctx.textAlign = 'left';
  ctx.fillText(spec.brandName.toUpperCase(), 36, 36);

  const stamp = `Dicetak: ${formatNowIndoStamp()}`;
  ctx.font = `600 12px ${FONT_FAMILY}`;
  const stampW = ctx.measureText(stamp).width + 24;
  drawRoundedRect(ctx, width - 36 - stampW, 18, stampW, 28, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.fillStyle = '#F0FDFA';
  ctx.textAlign = 'right';
  ctx.fillText(stamp, width - 48, 36);

  // Main Title
  ctx.textAlign = 'left';
  ctx.font = `800 26px ${FONT_FAMILY}`;
  ctx.fillStyle = '#FFFFFF';
  const titleLines = wrapTextLines(ctx, spec.title, width - 72, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 36, 74 + idx * 30);
  });

  // Subtitle + Filter Badge
  const subY = titleLines.length > 1 ? 128 : 106;
  ctx.font = `500 14px ${FONT_FAMILY}`;
  ctx.fillStyle = '#D1FAE5';
  const subtitleFull = spec.filterBadge
    ? `${spec.subtitle}  ·  ${spec.filterBadge}`
    : spec.subtitle;
  ctx.fillText(truncateText(ctx, subtitleFull, width - 72), 36, subY);

  let curY = headerH + 24;

  // Optional KPI Strip
  if (spec.kpis && spec.kpis.length > 0) {
    const gap = 16;
    const count = spec.kpis.length;
    const cardW = (width - 72 - gap * (count - 1)) / count;
    const cardH = 92;

    spec.kpis.forEach((kpi, idx) => {
      const cx = 36 + idx * (cardW + gap);
      drawRoundedRect(ctx, cx, curY, cardW, cardH, 16);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top accent strip
      const accentColor = ACCENT_HEX[kpi.accent || 'emerald'];
      drawRoundedRect(ctx, cx + 16, curY + 12, 34, 4, 2);
      ctx.fillStyle = accentColor;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.font = `600 12px ${FONT_FAMILY}`;
      ctx.fillStyle = '#64748B';
      ctx.fillText(truncateText(ctx, kpi.label, cardW - 32), cx + 16, curY + 34);

      ctx.font = `800 20px ${FONT_FAMILY}`;
      ctx.fillStyle = '#0F172A';
      ctx.fillText(truncateText(ctx, kpi.value, cardW - 32), cx + 16, curY + 61);

      if (kpi.sublabel) {
        ctx.font = `500 11px ${FONT_FAMILY}`;
        ctx.fillStyle = '#64748B';
        ctx.fillText(truncateText(ctx, kpi.sublabel, cardW - 32), cx + 16, curY + 80);
      }
    });

    curY += cardH + 20;
  }

  // Main Body
  const bodyW = width - 72;
  const footerH = 56;
  const availBodyH = height - curY - footerH - 22;

  if (spec.kind === 'growth') {
    drawGrowthChartBox(
      ctx,
      36,
      curY,
      bodyW,
      availBodyH,
      spec.points,
      spec.leftAxisLabel,
      spec.rightAxisLabel,
      spec.highlightNote,
      spec.valueFormat || 'count'
    );
  } else if (spec.kind === 'finance') {
    const hasRatios = Boolean(spec.ratios && spec.ratios.length > 0);
    const chartH = hasRatios ? availBodyH - 114 : availBodyH;
    drawFinanceChartBox(ctx, 36, curY, bodyW, chartH, spec.points);

    if (hasRatios && spec.ratios) {
      const rY = curY + chartH + 16;
      const rH = 98;
      const gap = 16;
      const rW = (bodyW - gap * (spec.ratios.length - 1)) / spec.ratios.length;
      spec.ratios.forEach((r, idx) => {
        const rx = 36 + idx * (rW + gap);
        drawRoundedRect(ctx, rx, rY, rW, rH, 16);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = `700 13px ${FONT_FAMILY}`;
        ctx.fillStyle = '#1E293B';
        ctx.textAlign = 'left';
        ctx.fillText(truncateText(ctx, r.label, rW - 110), rx + 16, rY + 28);

        ctx.font = `800 14px ${FONT_FAMILY}`;
        ctx.fillStyle = r.color;
        ctx.textAlign = 'right';
        ctx.fillText(r.rightLabel, rx + rW - 16, rY + 28);

        // Progress bar
        drawRoundedRect(ctx, rx + 16, rY + 42, rW - 32, 10, 5);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();

        const pW = Math.max(0, Math.min(100, r.pct)) / 100 * (rW - 32);
        if (pW > 0) {
          drawRoundedRect(ctx, rx + 16, rY + 42, Math.max(8, pW), 10, 5);
          ctx.fillStyle = r.color;
          ctx.fill();
        }

        ctx.textAlign = 'left';
        ctx.font = `500 11px ${FONT_FAMILY}`;
        ctx.fillStyle = '#64748B';
        ctx.fillText(truncateText(ctx, r.detail, rW - 32), rx + 16, rY + 76);
      });
    }
  } else if (spec.kind === 'horizontalBars') {
    drawHorizontalBarsBox(
      ctx,
      36,
      curY,
      bodyW,
      availBodyH,
      spec.items,
      spec.sectionHeading,
      spec.emptyText
    );
  } else if (spec.kind === 'donutBreakdown') {
    const hasExtra = Boolean(spec.extraBars && spec.extraBars.length > 0);
    const extraH = hasExtra ? 56 + (spec.extraBars?.length || 0) * 46 + 16 : 0;
    const donutH = hasExtra ? availBodyH - extraH - 16 : availBodyH;

    drawDonutBreakdownBox(
      ctx,
      36,
      curY,
      bodyW,
      donutH,
      spec.centerTitle,
      spec.centerValue,
      spec.centerSublabel,
      spec.segments
    );

    if (hasExtra && spec.extraBars) {
      drawHorizontalBarsBox(
        ctx,
        36,
        curY + donutH + 16,
        bodyW,
        extraH,
        spec.extraBars,
        spec.extraBarsHeading
      );
    }
  } else if (spec.kind === 'executiveAll') {
    const colGap = 18;
    const rowGap = 18;
    const halfW = (bodyW - colGap) / 2;
    const topH = 310;
    const botH = availBodyH - topH - rowGap;

    // Panel 1: Growth
    drawGrowthChartBox(
      ctx,
      36,
      curY,
      halfW,
      topH,
      spec.growthPoints,
      'Donatur Baru',
      'Akumulasi',
      spec.growthTitle
    );

    // Panel 2: Finance
    drawFinanceChartBox(
      ctx,
      36 + halfW + colGap,
      curY,
      halfW,
      topH,
      spec.financePoints
    );

    // Panel 3: Top Nominal
    drawHorizontalBarsBox(
      ctx,
      36,
      curY + topH + rowGap,
      halfW,
      botH,
      spec.topNominalItems,
      spec.topNominalTitle,
      'Belum ada data nominal komitmen.'
    );

    // Panel 4: Top Wilayah
    drawHorizontalBarsBox(
      ctx,
      36 + halfW + colGap,
      curY + topH + rowGap,
      halfW,
      botH,
      spec.topWilayahItems,
      spec.topWilayahTitle,
      'Belum ada data sebaran wilayah.'
    );
  }

  // Footer
  const footerY = height - footerH;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, footerY, width, footerH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, footerY);
  ctx.lineTo(width, footerY);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0F766E';
  ctx.fillText(`${spec.brandName} · dakwahpelosok.web.id`, 36, footerY + 33);

  ctx.textAlign = 'right';
  ctx.font = `500 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(
    truncateText(
      ctx,
      spec.footerNote || 'Laporan otomatis Panel Admin DAIKITA — Dakwah Pelosok',
      580
    ),
    width - 36,
    footerY + 33
  );

  return canvas.toDataURL('image/png');
}

export function downloadPngDataUrl(dataUrl: string, rawFileName: string): void {
  const fileName = sanitizeReportFileName(rawFileName);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function formatRpForText(amount: number): string {
  return formatRupiah(amount);
}
