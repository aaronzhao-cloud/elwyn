/** Helpers that keep <title> and meta description inside search-result length bounds. */
export const TITLE_TEMPLATE_SUFFIX = ' — Elwyn';

export interface MetaTitleOptions {
  /** Whether the site's title template (`%s — Elwyn`) will be appended. */
  withTemplate?: boolean;
  /** Text appended only when the rendered title would be shorter than `min`. */
  pad?: string;
  min?: number;
  max?: number;
}

export function fitMetaTitle(base: string, options: MetaTitleOptions = {}): string {
  const withTemplate = options.withTemplate ?? true;
  const min = options.min ?? 20;
  const max = options.max ?? 65;
  const template = withTemplate ? TITLE_TEMPLATE_SUFFIX : '';
  let title = base.trim();
  if (options.pad && title.length + template.length < min) title = `${title}${options.pad}`;
  if (title.length + template.length > max) {
    const allowed = Math.max(1, max - template.length);
    title = `${title.slice(0, allowed - 1).replace(/[\s,;:–—-]+$/, '')}…`;
  }
  return title;
}

export interface MetaDescriptionOptions {
  /** Text appended only when the description is shorter than `min`. */
  fill?: string;
  min?: number;
  max?: number;
}

export function fitMetaDescription(base: string, options: MetaDescriptionOptions = {}): string {
  const min = options.min ?? 80;
  const max = options.max ?? 165;
  let description = base.trim();
  const fill = options.fill?.trim();
  if (description.length < min && fill) {
    const room = max - description.length - 1;
    if (room > 0) {
      const addition = fill.length <= room ? fill : fill.slice(0, room).replace(/\s+\S*$/, '');
      description = `${description} ${addition}`.trim();
    }
  }
  return description;
}
