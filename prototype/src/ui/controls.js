// Parameterdefinitionen, Presets und Slider-UI.
// live: true heißt, die Änderung wirkt sofort; sonst startet die Simulation neu.
export const PARAMS = [
  { key: 'u0', label: 'u₀ Übersättigung', min: 0.1, max: 1.0, step: 0.01, live: true,
    hint: 'Feuchte. Paper: 0.3 bis 0.8. Wirkt sofort nur mit Rand „Reservoir“, sonst Neustart' },
  { key: 'gamma', label: 'Γ Wachstumsform', min: 0.2, max: 5.0, step: 0.05, live: false,
    hint: 'Temperatur-Ersatz. < 1 Plättchen, > 1 Säulen' },
  { key: 'lsat', label: 'L_sat Anlagerung', min: 0.2, max: 3.0, step: 0.05, live: true,
    hint: 'Paper: 1.0 bis 3.0' },
  { key: 'exy', label: 'ε_xy sechszählig', min: 0.0, max: 0.3, step: 0.005, live: true,
    hint: 'Paper: 0.2 (Γ < 1), 0.1 (Γ ≥ 1)' },
  { key: 'ez', label: 'ε_z basal/prismatisch', min: 0.0, max: 0.6, step: 0.005, live: true,
    hint: 'Paper: 0.05 bis 0.5 (Table 1)' },
  { key: 'nx', label: 'Gitter x = y', min: 32, max: 512, step: 16, live: false,
    hint: 'Paper: 400 (Plättchen), 128 (Säulen)' },
  { key: 'nz', label: 'Gitter z', min: 16, max: 320, step: 16, live: false,
    hint: 'Paper: 64 (Plättchen), 256 (Säulen)' },
  { key: 'boundary', label: 'Rand', type: 'select', live: false,
    options: [[1, 'periodisch (Paper)'], [0, 'geschlossen'], [2, 'Reservoir u = u₀']],
    hint: 'Periodisch und geschlossen: begrenzte Dampfmenge' },
  { key: 'reg', label: 'Regularisierung', type: 'select', live: true,
    options: [[1, 'an (Paper, Suppl. 2)'], [0, 'aus']],
    hint: 'Ersetzt A(n) bei negativer Steifigkeit' },
  { key: 'kA2', label: 'Gl. 1, Faktor vor A²∇φ', type: 'select', live: false,
    options: [[1, '1 (variationell, Karma-Rappel)'], [0.5, '1/2 (wie im Paper gedruckt)']],
    hint: 'Siehe docs/model.md' },
  { key: 'stepsPerFrame', label: 'Schritte pro Frame', min: 1, max: 400, step: 1, live: true,
    hint: 'Nur Geschwindigkeit, nicht Ergebnis' },
];

// Formen aus Demange et al. (2017), Table 1. Gitter kleiner als im Paper
// (400 × 400 × 64 bzw. 128 × 128 × 256), damit es auch auf schwächeren GPUs läuft;
// der Gitter-Slider geht bis zur Paper-Größe.
const PLATE = { nx: 256, ny: 256, nz: 48, dx: 0.8, exy: 0.2, seedRadius: 8, seedHalfHeight: 2,
  boundary: 1, reg: 1, kA2: 1, stepsPerFrame: 60 };
const COLUMN = { nx: 96, ny: 96, nz: 192, dx: 0.4, exy: 0.1, seedRadius: 8, seedHalfHeight: 4,
  boundary: 1, reg: 1, kA2: 1, stepsPerFrame: 100 };
export const PRESETS = {
  stellar: { label: 'Sterndendrit', values: { ...PLATE, gamma: 0.5, u0: 0.7, lsat: 1.0, ez: 0.05 } },
  fern: { label: 'Farndendrit', values: { ...PLATE, gamma: 0.5, u0: 0.8, lsat: 1.6, ez: 0.05 } },
  arms: { label: 'Plättchen mit Ästen', values: { ...PLATE, gamma: 0.4, u0: 0.6, lsat: 1.0, ez: 0.1 } },
  stellarPlate: { label: 'Sternplättchen', values: { ...PLATE, gamma: 0.5, u0: 0.5, lsat: 1.8, ez: 0.3 } },
  solidPlate: { label: 'Massives Plättchen', values: { ...PLATE, gamma: 0.25, u0: 0.4, lsat: 2.0, ez: 0.2 } },
  needles: { label: 'Nadeln', values: { ...COLUMN, gamma: 3.0, u0: 0.8, lsat: 1.0, ez: 0.5 } },
  prism: { label: 'Hohlprisma', values: { ...COLUMN, gamma: 3.0, u0: 0.3, lsat: 3.0, ez: 0.5 } },
};
export const DEFAULT_PRESET = 'stellar';

export function paramsToHash(p) {
  const keys = ['nx', 'ny', 'nz', 'dx', 'gamma', 'u0', 'lsat', 'exy', 'ez', 'seedRadius', 'seedHalfHeight',
    'boundary', 'reg', 'kA2'];
  return '#' + keys.map((k) => `${k}=${p[k]}`).join('&');
}

export function paramsFromHash(hash) {
  if (!hash || hash.length < 2) return null;
  const out = {};
  for (const part of hash.slice(1).split('&')) {
    const [k, v] = part.split('=');
    const n = Number(v);
    if (k && Number.isFinite(n)) out[k] = n;
  }
  return Object.keys(out).length ? out : null;
}

// Preset, dessen Werte exakt den aktuellen Parametern entsprechen (sonst null)
export function matchPreset(p) {
  const keys = ['nx', 'nz', 'dx', 'gamma', 'u0', 'lsat', 'exy', 'ez', 'boundary', 'reg', 'kA2'];
  for (const [id, preset] of Object.entries(PRESETS)) {
    if (keys.every((k) => Number(preset.values[k]) === Number(p[k]))) return id;
  }
  return null;
}

export function buildControls(container, presetContainer, params, { onLive, onRestart, onPreset }) {
  const inputs = {};
  container.innerHTML = '';
  for (const def of PARAMS) {
    const row = document.createElement('div');
    row.className = 'row';
    const field = def.type === 'select'
      ? `<select id="p-${def.key}">${def.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`
      : `<input type="range" id="p-${def.key}" min="${def.min}" max="${def.max}" step="${def.step}">`;
    row.innerHTML = `<label for="p-${def.key}"><span>${def.label}</span><span></span></label>
      ${field}
      <div class="hint">${def.hint}${def.live ? '' : ' · startet neu'}</div>`;
    const input = row.querySelector('input, select');
    const out = row.querySelector('label span:last-child');
    input.value = params[def.key];
    if (def.type !== 'select') out.textContent = params[def.key];
    input.addEventListener('input', () => {
      if (def.type !== 'select') out.textContent = input.value;
      if (def.live) onLive(def.key, Number(input.value));
    });
    input.addEventListener('change', () => {
      if (!def.live) onRestart(def.key, Number(input.value));
    });
    inputs[def.key] = { input, out };
    container.appendChild(row);
  }
  presetContainer.innerHTML = '';
  for (const [id, preset] of Object.entries(PRESETS)) {
    const b = document.createElement('button');
    b.textContent = preset.label;
    b.dataset.preset = id;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => onPreset(id));
    presetContainer.appendChild(b);
  }
  const markPreset = (p) => {
    const id = matchPreset(p);
    for (const b of presetContainer.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    }
  };
  markPreset(params);
  return {
    markPreset,
    set(p) {
      for (const def of PARAMS) {
        if (p[def.key] === undefined) continue;
        inputs[def.key].input.value = p[def.key];
        if (def.type !== 'select') inputs[def.key].out.textContent = p[def.key];
      }
    },
  };
}
