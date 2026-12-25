// Helles und dunkles Design. Standard: Systemeinstellung (prefers-color-scheme).
// Eine Wahl per Schalter wird gespeichert und gilt dann vor der Systemeinstellung.
const KEY = 'snowflakes-theme';
const THEME_COLOR = { dark: '#0b1020', light: '#e8edf4' };
const media = matchMedia('(prefers-color-scheme: light)');
const root = document.documentElement;
const button = document.getElementById('btn-theme');
const meta = document.querySelector('meta[name="theme-color"]');

function stored() {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

function apply(theme) {
  root.dataset.theme = theme;
  meta?.setAttribute('content', THEME_COLOR[theme]);
  if (button) {
    const light = theme === 'light';
    const label = light ? 'Dunkles Design' : 'Helles Design';
    button.setAttribute('aria-pressed', String(light));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}

apply(stored() ?? (media.matches ? 'light' : 'dark'));

media.addEventListener('change', (e) => {
  if (!stored()) apply(e.matches ? 'light' : 'dark');
});

button?.addEventListener('click', () => {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  try { localStorage.setItem(KEY, next); } catch {}
  apply(next);
});
