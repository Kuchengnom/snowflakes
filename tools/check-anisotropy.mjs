// Prüft die Anisotropie-Regularisierung (prototype/src/sim/anisotropy.js):
// Stetigkeit von A, kleinste Steifigkeit A + A'' je Richtung, Zeitschrittfaktor K.
// Aufruf: node tools/check-anisotropy.mjs
import { anisAngles, thetaMTable, phiM, stiffnessFactor } from '../prototype/src/sim/anisotropy.js';

const cases = [
  ['Plättchen, Lab Note 1', 0.05, 0.05],
  ['stellar dendrite', 0.2, 0.05],
  ['dendritic arms plate', 0.2, 0.1],
  ['stellar plate', 0.2, 0.3],
  ['needles / hollow prism', 0.1, 0.5],
];
const h = 1e-3;
// Nahe der c-Achse (φ → 0) ist A im Paper unstetig, cos 6θ ist dort nicht definiert.
// Darum erst ab φ = 10° gemessen.
const PMIN = (10 * Math.PI) / 180;
const deg = (r) => ((r * 180) / Math.PI).toFixed(1);
console.log('Fall | ε_xy | ε_z | θ_m(90°) | φ_m(θ=0) | min Steifigkeit θ (roh → reg.) | min Steifigkeit φ (roh → reg.) | K');
for (const [name, exy, ez] of cases) {
  const table = thetaMTable(exy, ez);
  const minStiff = (tab) => {
    const F = (t, p) => anisAngles(Math.abs(t), Math.min(Math.abs(p), Math.PI - Math.abs(p)), exy, ez, tab);
    let mt = Infinity, mp = Infinity;
    for (let i = 0; i <= 90; i++) for (let j = 1; j < 90; j++) {
      const t = (i / 90) * (Math.PI / 6), p = PMIN + (j / 90) * (Math.PI / 2 - PMIN);
      const a = F(t, p);
      mt = Math.min(mt, a + (F(t + h, p) - 2 * a + F(t - h, p)) / (h * h));
      mp = Math.min(mp, a + (F(t, p + h) - 2 * a + F(t, p - h)) / (h * h));
    }
    return [mt, mp];
  };
  const [rt, rp] = minStiff(null);
  const [gt, gp] = minStiff(table);
  console.log([name, exy, ez, deg(table[table.length - 1]), deg(phiM(ez, 1 + exy)),
    `${rt.toFixed(2)} → ${gt.toFixed(2)}`, `${rp.toFixed(2)} → ${gp.toFixed(2)}`,
    stiffnessFactor(exy, ez, table, 1).toFixed(1)].join(' | '));
}
