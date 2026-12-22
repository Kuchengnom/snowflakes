# Experimental WebGPU pseudo-spectral solver

Serve the repository root with `python3 -m http.server 8734 --bind 127.0.0.1`
and open `http://127.0.0.1:8734/tests/webgpu-spectral/` in a WebGPU browser.
The page compares both fields against the float64 SciPy implementation in
`tests/phase-spectral/reference.py` after 1 and 100 steps, with and without
the optional two-thirds spectral mask. For the unregularized polar option,
the 100-step differences are diagnostics, not passing tolerance checks: CPU/GPU
agreement has not been established over that interval. The fixture includes two rectangular
grids. Regenerate it with `python3 tests/webgpu-spectral/fixture.py`
(NumPy and SciPy required). Initial inputs are rounded to float32 before
the CPU calculation. The tests also check an analytical periodic vapour
mode and a Nyquist checkerboard, including their attenuation and filtering.

## API

```js
import { SpectralSolver } from './prototype/src/sim/spectral-gpu.js';
const solver = new SpectralSolver(device, {
  dimensions: [nx, ny, nz], dx: 0.8, dt: 0.0005,
  gamma: 0.5, lsat: 1.6, exy: 0.2, ez: 0.05, spectralFilter: false,
});
solver.setState(phi, vapour); // real arrays, x contiguous
const encoder = device.createCommandEncoder();
solver.encode(encoder, 1);
device.queue.submit([encoder.finish()]);
const { f, u } = await solver.readState();
solver.dispose();
```

All axes are powers of two from 4 through 512. The CPU reference uses
(z,y,x) array order, while the JavaScript dimensions are (x,y,z).
The solver uses periodic boundaries, a real first derivative with the
Nyquist mode set to zero, and a second derivative retaining its Nyquist
wave number. The optional mask is applied to input and output spectra.
It reduces aliasing of some products, without fully de-aliasing the
non-polynomial angular terms. The sin² polar taper and constant-Laplacian
split are experimental choices inherited from the CPU prototype.

`polarRegularization: 'none'` turns off the sin² taper for exploratory
comparison. The horizontal azimuth is undefined at the poles; at the numerical
axis the implementation uses a base value and zero derivative as a convention.
This is singular and not a validated reproduction of the paper's regularization.
With deterministic asymmetric float32 inputs and dt 0.0005, all one-step
CPU/GPU comparisons passed 2e-5, but after 100 steps three of eight configurations
exceeded the 1e-4 maximum-error tolerance. The largest observed phase difference
was 0.003991. These results are printed as diagnostics, not passing checks.

`polarRegularization: 'cap', polarCap: 0.0625` selects an experimental
continuously differentiable polar cap. For s=(p_x²+p_y²)/|p|², it multiplies the horizontal
anisotropy by smoothstep(s/polarCap); the weight is exactly one outside the
cap. This removes its directional discontinuity at the axis while leaving
the existing horizontal regularization unchanged outside the cap. The
threshold is sin² of the cap's angular radius (0.0625 is about 14.5°).
This changes the model inside the cap, and its stability and morphology must
be evaluated independently; the published supplementary regularization has
not been established as equivalent.

## Limits

These comparisons check implementation consistency over short, small-grid
runs. They do not establish convergence at growth times, physical accuracy,
a branched crystal, or agreement with the published morphology. The shader
uses float32 arithmetic and approximated angular boundary tables. The solver
requires roughly 96 bytes per voxel for its ten working fields, plus FFT
resources and optional readback. Each step uses 20 three-dimensional FFTs
(22 with filtering), so large simulations can be expensive. Device limits
also constrain individual storage bindings. The 400-cell reference axes
are not radix-2 and cannot be represented directly by this implementation.

## Timing and resource lifetime

Open `benchmark.html?steps=10` or `benchmark.html?steps=100` under the same
server. This measures wall time for encoding, submission and
`queue.onSubmittedWorkDone()` after one warm-up step. Readback is excluded.
It resets the initial fields after warm-up and checks both fields for finite
values after the timed run.

A headless Chrome 159 WebGPU run on the local Mac, with a 128×128×32 grid,
dt=0.0005, Γ=0.5 and filtering off, measured 123.4 ms for 10 steps and
1,233 ms for 100 steps. These are single-run wall-clock observations and may
vary with hardware, browser, GPU scheduling and concurrent load. Both runs
had finite fields and 64 positive-phase voxels. The short simulated times
do not establish crystal growth or morphology.

The solver owns ten field buffers, three parameter buffers and six FFT
parameter buffers for this grid. `dispose()` destroys all 19, clears the
bind-group cache and disposes the FFT plan. Readback uses a temporary staging
buffer destroyed in a finally block. Both benchmark runs checked the
disposed flags, empty cache and GPU completion without uncaptured errors.
WebGPU pipelines and bind groups have no explicit destroy method and are
released by the browser when no longer referenced. Finish submitting all
encoded commands before disposing the solver.

## Exploratory growth and timestep check

`grow.html` computes actual 3D fields and meshes at configurable checkpoints.
It is a research harness, not a validated demo preset. Its default filtered
fern experiment uses 128×128×64, dx=0.8, Γ=0.5, u₀=0.8, Lsat=1.6,
εxy=0.2, εz=0.05, a smooth radius-8/half-height-1-cell seed, and dt=0.0125.
The reference does not specify the seed height or diffuse profile. At t=50
all grid faces were ice-free, but the surface remained a compact faceted plate.

`results/timestep-refinement.json` contains a local Chrome WebGPU experiment
at matched t=5 and t=25 with dt=0.0125, 0.00625 and 0.003125. The runs used
the same domain, seed and filter. At t=25 phase RMS differences between
successive refinements decreased from 0.00218 to 0.00130, while maximum local
phase differences decreased from 0.222 to 0.0855. The positive-phase masks
changed at 64 and 44 voxels respectively. Both fields remained finite and no
ice touched a grid face. These are temporal checks at a single spacing; they
are not convergence or reference validation of late-time branching.

`refine.html` repeats a filtered timestep comparison on a
64×64×32 grid. The defaults run dt=0.0005 and 0.00025 through t=5 and can
take several minutes. Results include finite-field and face-contact checks
and differences of both full 3D fields; copy the displayed JSON to save them.
The recorded result is `results/untapered-timestep-screen.json`. This screen
does not establish convergence or validate the polar treatment.

To regenerate the CPU fixture and detect stale data, run
`python3 tests/webgpu-spectral/fixture.py` or add `--check` respectively.
