# Experimental CPU pseudo-spectral split

This research prototype evaluates spatial derivatives in Fourier space and applies
an implicit constant-Laplacian split to an explicit nonlinear remainder. It uses
the experimental sin² polar taper, not the published anisotropy away from the
equator. The paper does not specify enough of its splitting to assert that this
is the authors' scheme. By default there is no spectral filtering; an optional two-thirds truncation mitigates quadratic aliasing only. First derivatives zero the Nyquist mode on even grids; the constant second-derivative terms retain it. The method is **not validated for crystal growth**
and is not connected to the studio.

With NumPy and SciPy installed, run:

```
python3 -m unittest discover -s tests/phase-spectral -p 'test_*.py'
```

The tests cover angular derivatives, periodic derivatives, linear vapour and phase Nyquist modes, optional filtering, and short-time temporal refinement. They do not prove nonlinear stability,
spatial convergence, branching, agreement with the paper, or performance at
its 400×400×64 grid size.

`grow.py` runs a configurable full 3D rectangular experiment and records
phase/vapour ranges, six-face contacts and ray-based projected radii at each
checkpoint. For example, to reproduce the first exploratory run:

```
python3 tests/phase-spectral/grow.py --nx 96 --ny 96 --nz 32 --dx .8 --dt .025 --u0 .8 --lsat 1.6 --seed-radius 8 --seed-half-height 1 --times 5 10 25 50 --output-dir /tmp/snow-spectral-run
```

This evaluates the full field without imposing reflection symmetry. Output
includes compressed 3D fields and JSON metrics. It stops at a checkpoint
when ice touches a face. The paper does not specify the seed half-height or
diffuse seed profile. The recorded 96×96×32 run in `results/` had ice on both
z faces at t=50, so it is not a valid reference comparison. Spectral truncation
can be enabled with `--filter`; it mitigates quadratic aliasing only, and
changes the initial field at the first step.

Use `--fast` for an equivalent real-FFT implementation that accumulates flux
divergences in frequency space. Full complex and real FFT variants are checked
against each other for 100 steps on a small rectangular grid with filtering both
on and off. This is a consistency check, not a morphology validation.

The angular-gradient test compares the tapered energy's derivative against
centered finite differences at 4,096 deterministic random gradient directions.
A separate isotropic smooth-mode check compares the phase update to its
analytic continuum right-hand side at a small timestep. These checks cover the
implemented modified model; they do not validate its polar taper or morphology
against the Demange reference.

For controlled experiments, `--no-polar-taper` selects the untapered azimuth.
It is undefined on the polar axis, where the code assigns a numerical
convention; its flux diverges on approach to that axis. This option is not a
validated or necessarily stable representation of the published model. The
corresponding 100-step GPU/CPU comparisons currently exceed the existing
tolerance in several cases; see `tests/webgpu-spectral/README.md`.

`--polar-cap 0.0625` selects the experimental smooth cap in CPU growth runs;
it is unchanged from the untapered angular energy outside that polar region.
It is a modified model, not a reconstruction of the reference supplement.
`polar_precision.py` compares sensitivity to rounding the initial fields once
to float32 before evolving them in float64, for all three polar treatments.
