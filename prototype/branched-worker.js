import {grow, mesh} from './src/sim/reiter.mjs';
self.onmessage = ({data}) => {
  try {
    const {cells, steps, contact} = grow({radius:110, ...data});
    const {positions, indices} = mesh(cells);
    const vertices = new Float32Array(positions);
    const triangles = new Uint32Array(indices);
    self.postMessage({vertices, triangles, steps, contact, count:cells.length}, [vertices.buffer, triangles.buffer]);
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
