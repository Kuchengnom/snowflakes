// Naive Surface Nets: Isofläche phi = iso aus einem Skalarfeld (x schnellste Achse).
// Innen = phi > iso. Liefert Positionen (zentriert, mit Gitterabstand dx skaliert) und Indizes.
export function surfaceNets(src, sx0, sy0, sz0, dx = 1, iso = 0) {
  // Rand mit einer Schicht Dampf (-1) auffüllen, damit die Fläche geschlossen ist
  const nx = sx0 + 2, ny = sy0 + 2, nz = sz0 + 2;
  const field = new Float32Array(nx * ny * nz).fill(-1);
  for (let z = 0; z < sz0; z++)
    for (let y = 0; y < sy0; y++) {
      const o = sx0 * (y + sy0 * z);
      field.set(src.subarray(o, o + sx0), 1 + nx * (y + 1 + ny * (z + 1)));
    }
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cubeVert = new Int32Array(cx * cy * cz).fill(-1);
  const pos = [];
  const idx = [];
  const F = (x, y, z) => field[x + nx * (y + ny * z)] - iso;
  const ox = (nx - 1) / 2, oy = (ny - 1) / 2, oz = (nz - 1) / 2;

  // Kanten eines Würfels als Eckpaare (Ecke k: bit0 = x, bit1 = y, bit2 = z)
  const edges = [];
  for (let a = 0; a < 8; a++)
    for (let b = 0; b < 3; b++) {
      const c = a | (1 << b);
      if (c !== a) edges.push([a, c]);
    }

  const v = new Float32Array(8);
  for (let z = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++) {
        let mask = 0;
        for (let k = 0; k < 8; k++) {
          v[k] = F(x + (k & 1), y + ((k >> 1) & 1), z + ((k >> 2) & 1));
          if (v[k] > 0) mask |= 1 << k;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const [a, b] of edges) {
          const va = v[a], vb = v[b];
          if ((va > 0) === (vb > 0)) continue;
          const t = va / (va - vb);
          sx += (a & 1) + t * ((b & 1) - (a & 1));
          sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
          cnt++;
        }
        cubeVert[x + cx * (y + cy * z)] = pos.length / 3;
        pos.push((x + sx / cnt - ox) * dx, (z + sz / cnt - oz) * dx, (y + sy / cnt - oy) * dx);
      }

  // three.js: y ist oben. Gitter-z wird zu Welt-y, Gitter-y zu Welt-z.
  // Das spiegelt die Händigkeit, daher wird die Windung unten umgedreht.
  const C = (x, y, z) => cubeVert[x + cx * (y + cy * z)];
  for (let z = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++) {
        const p = [x, y, z];
        const inside0 = F(x, y, z) > 0;
        for (let a = 0; a < 3; a++) {
          const u = (a + 1) % 3, w = (a + 2) % 3;
          if (p[u] === 0 || p[w] === 0) continue;
          const q = [x, y, z];
          q[a] += 1;
          const inside1 = F(q[0], q[1], q[2]) > 0;
          if (inside0 === inside1) continue;
          const c0 = C(x, y, z);
          const pu = [x, y, z]; pu[u] -= 1;
          const puw = [...pu]; puw[w] -= 1;
          const pw = [x, y, z]; pw[w] -= 1;
          const c1 = C(...pu), c2 = C(...puw), c3 = C(...pw);
          if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) continue;
          // Windung (c0, c1, c2, c3) hat Normale +e_a im Gitter; nach dem y/z-Tausch -e_a.
          if (!inside0) idx.push(c0, c1, c2, c0, c2, c3);
          else idx.push(c0, c3, c2, c0, c2, c1);
        }
      }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}
