// Colour, type and slide-size tokens shared by the editor, exports and generator.
export const THEMES = {
  studio: { name: 'Studio cobalt', accent: '#2B50E2', secondary: '#13A38B', tertiary: '#F2A33A', panel: '#101B3F', ink: '#141B31', paper: '#FFFFFF', font: 'modern' },
  forest: { name: 'Forest editorial', accent: '#ECA24C', secondary: '#86ABAA', tertiary: '#B8503C', panel: '#154E46', ink: '#182927', paper: '#F5F0E7', font: 'editorial' },
  midnight: { name: 'Midnight blue', accent: '#A8B9FF', secondary: '#70C5CD', tertiary: '#6275C6', panel: '#182A50', ink: '#18243C', paper: '#F0F3FC', font: 'modern' },
  plum: { name: 'Plum & sandstone', accent: '#F0C17F', secondary: '#BCA4D1', tertiary: '#AD5F7F', panel: '#452C4C', ink: '#36253B', paper: '#FAF1E8', font: 'bookish' },
  coast: { name: 'Coastal clear', accent: '#0B7A8C', secondary: '#F0705A', tertiary: '#9CCFD0', panel: '#0C3B4A', ink: '#12303A', paper: '#F3F8F8', font: 'friendly' },
  signal: { name: 'Signal red', accent: '#D92B2B', secondary: '#1F1F24', tertiary: '#B9BCC4', panel: '#1B1B20', ink: '#1B1B20', paper: '#F6F6F7', font: 'classic' },
  orchard: { name: 'Orchard green', accent: '#5B8C1A', secondary: '#E4572E', tertiary: '#F3C14B', panel: '#22371A', ink: '#1F2B18', paper: '#FBFCF6', font: 'editorial' },
  graphite: { name: 'Graphite & lime', accent: '#C5E84B', secondary: '#7E8CA0', tertiary: '#4F5B6B', panel: '#20262E', ink: '#1C2127', paper: '#F2F4F5', font: 'modern' }
};

// Every face ships with Windows and has measured widths in metrics.mjs, so text wraps the same everywhere.
export const TYPOGRAPHY = {
  modern: { name: 'Modern · Segoe UI', head: 'Segoe UI', body: 'Segoe UI' },
  editorial: { name: 'Editorial · Georgia + Segoe UI', head: 'Georgia', body: 'Segoe UI' },
  classic: { name: 'Classic · Arial', head: 'Arial', body: 'Arial' },
  bookish: { name: 'Bookish · Palatino + Segoe UI', head: 'Palatino Linotype', body: 'Segoe UI' },
  friendly: { name: 'Friendly · Trebuchet MS', head: 'Trebuchet MS', body: 'Trebuchet MS' }
};
export const FALLBACK = {
  'Segoe UI': "'Segoe UI', 'Helvetica Neue', Arial, sans-serif",
  Georgia: "Georgia, 'Times New Roman', serif",
  Arial: 'Arial, Helvetica, sans-serif',
  'Palatino Linotype': "'Palatino Linotype', Palatino, 'Book Antiqua', serif",
  'Trebuchet MS': "'Trebuchet MS', 'Segoe UI', sans-serif"
};

export const SIZES = {
  '16:9': { name: 'Widescreen 16:9', w: 1280, h: 720 },
  '16:10': { name: 'Laptop 16:10', w: 1152, h: 720 },
  '4:3': { name: 'Standard 4:3', w: 960, h: 720 }
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const mix = (a, b, p) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * p).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const luminance = hex => { const [r, g, b] = rgb(hex).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
export function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
export const inkOn = (bg, dark = '#141B31') => contrast('#FFFFFF', bg) >= contrast(dark, bg) ? '#FFFFFF' : dark;
/** Nudges a colour toward black or white until it is readable on bg. */
export function readable(color, bg, min = 4.5) {
  const target = luminance(bg) > .3 ? '#000000' : '#FFFFFF';
  for (let p = 0; p <= 1; p += .08) { const c = mix(color, target, p); if (contrast(c, bg) >= min) return c; }
  return target;
}
/** Deck theme with the user's optional accent and type choices applied. */
export function resolveTheme(deck) {
  const d = typeof deck === 'string' ? { theme: deck } : deck || {};
  const base = THEMES[d.theme] || THEMES.forest;
  const type = TYPOGRAPHY[d.typography] || TYPOGRAPHY[base.font];
  return { ...base, ...(isHex(d.accent) ? { accent: d.accent.toUpperCase() } : {}), head: type.head, body: type.body };
}
/** Darkens a fill just enough that its best text colour passes contrast. */
export function solid(color, dark) { let c = color; for (let p = .04; contrast(inkOn(c, dark), c) < 4.6 && p < 1; p += .04) c = mix(color, '#000000', p); return c; }
