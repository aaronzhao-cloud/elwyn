/**
 * Pure helpers for the report score ring (SVG donut). Kept outside the .astro script so they
 * can be unit-tested in Node.
 */
export interface RingMetrics {
  /** Clamped integer score, 0–100. */
  value: number;
  radius: number;
  circumference: number;
  /** Length of the coloured arc. */
  dash: number;
  /** stroke-dashoffset for the coloured arc (full circle minus arc). */
  offset: number;
}

export function ringMetrics(score: unknown, radius = 42): RingMetrics {
  const n = Number(score);
  const value = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
  const circumference = 2 * Math.PI * radius;
  const dash = (circumference * value) / 100;
  return { value, radius, circumference, dash, offset: circumference - dash };
}

/** Builds the score ring markup used in the report result card. */
export function scoreRingHtml(score: unknown, gradientId = 'elwyn-score-grad'): string {
  const m = ringMetrics(score);
  const c = m.circumference.toFixed(1);
  return `<div class="relative h-28 w-28 shrink-0">
    <svg viewBox="0 0 100 100" class="h-28 w-28 -rotate-90" aria-hidden="true">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#38bdf8"></stop>
          <stop offset="50%" stop-color="#4f6ef7"></stop>
          <stop offset="100%" stop-color="#a855f7"></stop>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="${m.radius}" fill="none" stroke="currentColor" class="text-gray-200 dark:text-slate-700" stroke-width="8"></circle>
      <circle cx="50" cy="50" r="${m.radius}" fill="none" stroke="url(#${gradientId})" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" style="--ring-c:${c};--ring-d:${m.offset.toFixed(1)}" class="score-ring-arc"></circle>
    </svg>
    <span class="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-primary dark:text-white">${m.value}%</span>
  </div>`;
}

/** Converts a hex colour to an rgba() string (used for the soft glow shadow under the button). */
export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num) || full.length !== 6) return `rgba(79, 110, 247, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
