// Parameterdefinitionen, Presets und Slider-UI.
// live: true heißt, die Änderung wirkt sofort; sonst startet die Simulation neu.
export const PARAMS = [
  { key: 'u0', label: 'u₀ Übersättigung', min: 0.1, max: 1.0, step: 0.01, live: true,
    hint: 'Feuchte. Paper: 0.3 bis 0.8' },
  { key: 'gamma', label: 'Γ Wachstumsform', min: 0.2, max: 4.0, step: 0.05, live: false,
    hint: 'Temperatur-Ersatz. < 1 Plättchen, > 1 Säulen' },
  { key: 'lsat', label: 'L_sat Anlagerung', min: 0.2, max: 3.0, step: 0.05, live: true,
    hint: 'Paper: 1.0, 1.6, 1.8' },
  { key: 'exy', label: 'ε_xy sechszählig', min: 0.0, max: 0.1, step: 0.005, live: true,
    hint: 'Paper: 0.2 / 0.1. Hier stabil getestet bis 0.05' },
  { key: 'ez', label: 'ε_z basal/prismatisch', min: -0.3, max: 0.3, step: 0.005, live: true,
    hint: 'Wert im Paper je Morphologie' },
  { key: 'stepsPerFrame', label: 'Schritte pro Frame', min: 1, max: 200, step: 1, live: true,
    hint: 'Nur Geschwindigkeit, nicht Ergebnis' },
];

export const PRESETS = {
  plate: {
    label: 'Plättchen / Dendrit',
    values: { nx: 160, ny: 160, nz: 32, dx: 0.8, gamma: 0.4, u0: 0.6, lsat: 1.0, exy: 0.05, ez: 0.05,
      seedRadius: 6, seedHalfHeight: 2, stepsPerFrame: 40 },
  },
  column: {
    label: 'Säule',
    values: { nx: 64, ny: 64, nz: 128, dx: 0.8, gamma: 3.0, u0: 0.5, lsat: 1.0, exy: 0.05, ez: 0.05,
      seedRadius: 8, seedHalfHeight: 3, stepsPerFrame: 60 },
  },
};

export function paramsToHash(p) {
  const keys = ['nx', 'ny', 'nz', 'dx', 'gamma', 'u0', 'lsat', 'exy', 'ez', 'seedRadius', 'seedHalfHeight'];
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

export function buildControls(container, presetContainer, params, { onLive, onRestart, onPreset }) {
  const inputs = {};
  container.innerHTML = '';
  for (const def of PARAMS) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<label><span>${def.label}</span><span></span></label>
      <input type="range" min="${def.min}" max="${def.max}" step="${def.step}">
      <div class="hint">${def.hint}${def.live ? '' : ' · startet neu'}</div>`;
    const input = row.querySelector('input');
    const out = row.querySelector('label span:last-child');
    input.value = params[def.key];
    out.textContent = params[def.key];
    input.addEventListener('input', () => {
      out.textContent = input.value;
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
    b.addEventListener('click', () => onPreset(id));
    presetContainer.appendChild(b);
  }
  return {
    set(p) {
      for (const def of PARAMS) {
        if (p[def.key] === undefined) continue;
        inputs[def.key].input.value = p[def.key];
        inputs[def.key].out.textContent = p[def.key];
      }
    },
  };
}
