// Oberflächenspannungs-Anisotropie A(n) und ihre Regularisierung nach
// Demange et al. (2017), Supplementary Material 2 ("3D faceting algorithm"),
// das die 2D-Methode von Eggleston, McFadden & Voorhees (2001) auf 3D erweitert.
//
// Winkel wie im Supplement: theta = Polarwinkel in der Basalebene,
// phi = Winkel zur c-Achse (im Paper-Haupttext psi).
//   A(theta, phi) = 1 + exy cos(6 theta) + ez cos(2 phi)
// Für exy > (1 + ez cos 2phi) / 35 bzw. ez > (1 + exy cos 6theta) / 3 wird die
// Steifigkeit A + A'' negativ (fehlende Orientierungen). Dort wird A durch eine
// Kosinusfunktion ersetzt, die A und A' am Rand des Sektors stetig fortsetzt
// (Supplement Gl. 3 und 4).
//
// Diese Datei ist die JS-Referenz. Der WGSL-Code in solver.js rechnet dasselbe;
// die Tabelle für theta_m(phi) kommt von hier.

export const TABLE_N = 65; // Stützstellen für theta_m über phi in [0, pi/2]

// theta_m für gegebenen Wert c = 1 + ez cos(2 phi), Supplement Gl. 2:
//   6 exy sin(6 t) cos(t) / sin(t) = 1 + exy cos(6 t) + ez cos(2 phi)
// 0, wenn es keine fehlenden Orientierungen gibt (exy <= c / 35).
export function thetaM(exy, c) {
  if (!(exy > c / 35)) return 0;
  const f = (t) => (6 * exy * Math.sin(6 * t) * Math.cos(t)) / Math.sin(t) - (c + exy * Math.cos(6 * t));
  // f(0+) = 35 exy - c > 0, f(pi/6) = -(c - exy) < 0: erste Nullstelle von 0 aus
  let lo = 1e-6, hi = Math.PI / 6;
  const n = 64;
  for (let i = 1; i <= n; i++) {
    const t = (i / n) * (Math.PI / 6);
    if (f(t) < 0) { hi = t; lo = ((i - 1) / n) * (Math.PI / 6) || 1e-6; break; }
  }
  for (let k = 0; k < 60; k++) {
    const m = 0.5 * (lo + hi);
    if (f(m) > 0) lo = m; else hi = m;
  }
  return 0.5 * (lo + hi);
}

// phi_m für c' = 1 + exy cos(6 theta). Supplement Gl. 2 hat hier die
// geschlossene Lösung cos^2(phi_m) = (c' - ez) / (2 ez), gültig für ez > c' / 3.
export function phiM(ez, c) {
  if (!(ez > c / 3)) return 0;
  return Math.acos(Math.sqrt((c - ez) / (2 * ez)));
}

// Tabelle theta_m(phi) auf [0, pi/2], gleichmäßig.
export function thetaMTable(exy, ez) {
  const t = new Float32Array(TABLE_N);
  for (let i = 0; i < TABLE_N; i++) {
    const phi = (i / (TABLE_N - 1)) * (Math.PI / 2);
    t[i] = thetaM(exy, 1 + ez * Math.cos(2 * phi));
  }
  return t;
}

// theta_m(phi): Startwert aus der Tabelle, dann zwei Newton-Schritte auf
// Supplement Gl. 2. Ohne Newton erzeugt die lineare Interpolation Knicke in A
// entlang phi. Der WGSL-Code macht genau dasselbe.
export function thetaMRefined(table, phi, exy, ez) {
  const c = 1 + ez * Math.cos(2 * phi);
  if (!(exy > c / 35)) return 0;
  const s = (phi / (Math.PI / 2)) * (TABLE_N - 1);
  const i = Math.min(Math.floor(s), TABLE_N - 2);
  const w = s - i;
  let t = Math.max(table[i] * (1 - w) + table[i + 1] * w, 1e-3);
  for (let k = 0; k < 2; k++) {
    const s6 = Math.sin(6 * t), c6 = Math.cos(6 * t), ct = Math.cos(t) / Math.sin(t);
    const f = 6 * exy * s6 * ct - c - exy * c6;
    const df = 6 * exy * (6 * c6 * ct - s6 * ct * ct);
    t = Math.min(Math.max(t - f / df, 1e-4), Math.PI / 6);
  }
  return t;
}

// Reduzierte Winkel aus einem (nicht normierten) Gradienten:
// at = |theta| in [0, pi/6], fr = phi in [0, pi/2] (Symmetrie von A).
export function reducedAngles(px, py, pz) {
  const r = Math.hypot(px, py);
  const th = Math.atan2(py, px);
  const sec = Math.PI / 3;
  const at = Math.abs(th - Math.round(th / sec) * sec);
  const ph = Math.atan2(r, pz);
  const fr = Math.min(ph, Math.PI - ph);
  return [at, fr];
}

// A(theta, phi), optional regularisiert. table = thetaMTable(exy, ez) oder null.
export function anisAngles(at, fr, exy, ez, table) {
  const base = 1 + exy * Math.cos(6 * at) + ez * Math.cos(2 * fr);
  if (!table) return base;
  const tm = thetaMRefined(table, fr, exy, ez);
  const pm = phiM(ez, 1 + exy * Math.cos(6 * at));
  const inT = tm > 1e-4 && at < tm;
  const inP = pm > 1e-4 && fr < pm;
  if (!inT && !inP) return base;
  let aT = 0, aP = 0;
  if (inT) {
    const B1 = (6 * exy * Math.sin(6 * tm)) / Math.sin(tm);
    const A1 = 1 + exy * Math.cos(6 * tm) + ez * Math.cos(2 * fr) - B1 * Math.cos(tm);
    aT = A1 + B1 * Math.cos(at);
  }
  if (inP) {
    const B2 = (2 * ez * Math.sin(2 * pm)) / Math.sin(pm);
    const A2 = 1 + exy * Math.cos(6 * at) + ez * Math.cos(2 * pm) - B2 * Math.cos(pm);
    aP = A2 + B2 * Math.cos(fr);
  }
  if (inT && !inP) return aT;
  if (inP && !inT) return aP;
  const dt = tm - at, dp = pm - fr;
  const alpha = dt / Math.max(Math.hypot(dt, dp), 1e-12);
  return alpha * aT + (1 - alpha) * aP;
}

export function anis(px, py, pz, exy, ez, table) {
  if (px * px + py * py + pz * pz < 1e-12) return 1;
  const [at, fr] = reducedAngles(px, py, pz);
  return anisAngles(at, fr, exy, ez, table);
}

// Größter Wert von (Steifigkeit / A) über alle Orientierungen, für die
// Zeitschrittgrenze des expliziten Verfahrens. Steifigkeit je Richtung:
// A + d²A/dtheta² (Basalebene) und A + d²A/dphi² (zur c-Achse).
// Grobe Schätzung; die tatsächliche Grenze ist im Test ermittelt (docs/model.md).
export function stiffnessFactor(exy, ez, table, kA2 = 0.5) {
  let k = kA2;
  const h = 1e-3;
  const f = (t, p) => anisAngles(Math.abs(t), Math.min(Math.abs(p), Math.PI - Math.abs(p)), exy, ez, table);
  for (let i = 0; i <= 30; i++) {
    const t = (i / 30) * (Math.PI / 6);
    for (let j = 0; j <= 30; j++) {
      const p = 0.1 + (j / 30) * (Math.PI / 2 - 0.1);
      const a = f(t, p);
      const stT = a + (f(t + h, p) - 2 * a + f(t - h, p)) / (h * h);
      const stP = a + (f(t, p + h) - 2 * a + f(t, p - h)) / (h * h);
      k = Math.max(k, stT / a, stP / a);
    }
  }
  return k;
}
