# WebGPU 3D FFT

Serve the repository root with `python3 -m http.server 8734 --bind 127.0.0.1`
and open `http://127.0.0.1:8734/tests/webgpu-fft/` in a WebGPU browser.
The page compares both directions with the direct complex DFT and checks
round trips, singleton axes, the maximum supported axis length, repeated encodes in one command buffer, and invalid
inputs. The results are printed in the page.

```js
import { FFT3D } from '../../prototype/src/sim/fft/fft3d.js';

const fft = new FFT3D(device, [nx, ny, nz]);
const encoder = device.createCommandEncoder();
fft.encode(encoder, complexStorageBuffer);
fft.encode(encoder, complexStorageBuffer, { inverse: true });
device.queue.submit([encoder.finish()]);
// Dispose when no more commands using the plan will be submitted.
fft.dispose();
```

The buffer contains interleaved real and imaginary f32 values, with x
contiguous. It requires STORAGE usage and at least `nx*ny*nz*8` bytes.
Each dimension must be a power of two from 1 to 512. The forward transform
is unnormalized and the inverse divides by the total number of elements.
The plan checks device limits. Each workgroup transforms one line in shared
memory and each axis is dispatched separately.

This is a numerical building block. It is not connected to the phase-field
solver and does not establish agreement with the snow-crystal reference.
