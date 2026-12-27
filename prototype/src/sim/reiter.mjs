// Reiter (2005), a planar hexagonal cellular automaton.
// Boundary cells maintain the background vapor beta.
export function grow({radius = 100, steps = 1500, beta = 0.4, gamma = 0.001, alpha = 1} = {}) {
  const size = 2 * radius + 3;
  const count = size * size;
  const offsets = [1, -1, size, -size, size - 1, 1 - size];
  const center = (radius + 1) * size + radius + 1;
  let mass = new Float64Array(count).fill(beta);
  let next = new Float64Array(count).fill(beta);
  const receptive = new Uint8Array(count);
  const ice = new Uint8Array(count);
  const cells = [];
  for (let r = -radius + 1; r < radius; r++) {
    for (let q = -radius + 1; q < radius; q++) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) >= radius) continue;
      cells.push({i:center + q + r * size, q, r});
    }
  }
  mass[center] = 1;
  ice[center] = 1;
  let completed = 0;
  let contact = false;
  for (; completed < steps && !contact; completed++) {
    receptive.fill(0);
    for (const {i} of cells) {
      if (ice[i]) {
        receptive[i] = 1;
        for (const d of offsets) receptive[i + d] = 1;
      }
    }
    for (const {i,q,r} of cells) {
      let incoming = 0;
      for (const d of offsets) if (!receptive[i + d]) incoming += mass[i + d];
      next[i] = receptive[i]
        ? mass[i] + gamma + alpha * incoming / 12
        : (1 - alpha / 2) * mass[i] + alpha * incoming / 12;
    }
    [mass, next] = [next, mass];
    for (const {i,q,r} of cells) {
      if (receptive[i] && mass[i] >= 1) {
        ice[i] = 1;
        if (Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r)) >= radius - 2) contact = true;
      }
    }
  }
  return {cells:cells.filter(({i}) => ice[i]).map(({q,r}) => ({q,r})), steps:completed, contact};
}

// Each frozen cell becomes a hexagonal prism. Only exterior faces are emitted.
export function mesh(cells, thickness = 0.35) {
  const occupied = new Set(cells.map(({q,r}) => q+','+r));
  const neighbors = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  const positions = [], indices = [];
  const face = points => {
    const start = positions.length / 3;
    for (const p of points) positions.push(...p);
    for (let j = 1; j + 1 < points.length; j++) indices.push(start,start+j,start+j+1);
  };
  for (const {q,r} of cells) {
    const x = Math.sqrt(3) * (q + r/2), y = 1.5*r;
    const ring = Array.from({length:6}, (_,k) => {
      const t = Math.PI/3*k + Math.PI/6;
      return [x+Math.cos(t), y+Math.sin(t)];
    });
    face(ring.map(([a,b]) => [a,b,thickness/2]));
    face(ring.slice().reverse().map(([a,b]) => [a,b,-thickness/2]));
    for (let k=0;k<6;k++) {
      const [dq,dr] = neighbors[k];
      if (occupied.has((q+dq)+','+(r+dr))) continue;
      // Neighbor direction k is 60*k degrees, while ring vertex k is 30+60*k.
      const [a,b] = ring[(k+5)%6], [c,d] = ring[k];
      face([[a,b,-thickness/2],[c,d,-thickness/2],[c,d,thickness/2],[a,b,thickness/2]]);
    }
  }
  return {positions,indices};
}
