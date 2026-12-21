# Small periodic CPU reference

The NumPy script independently evaluates the experimental sin² phase-field
stencil in float64. It uses centered face gradients, periodic wrapping and an analytic
derivative of the angular energy. The GPU uses float32 arithmetic and a float32
angle table. The CPU uses double precision for the table and derivative. Both use a clipped explicit
phase update. This checks implementation agreement, not the physical validity
of the model or agreement with the published spectral solver.

Run `python3 tests/phase-cpu/reference.py --size 16 --time .2 --dt .002`.
Regenerate the small browser fixture with `python3 tests/phase-cpu/fixture.py`; use `python3 tests/phase-cpu/fixture.py --check` to detect a stale fixture.
Serve the repository and open `/tests/phase-cpu/` in a WebGPU browser to see
the RMS and maximum errors at initialization and after one and 100 steps. The check passes only if every maximum error is below 5e-6. The seed radius is reduced
to three cells for this small periodic domain. The seed half-height is one cell.

For a temporal comparison at t=0.2 on a 16³ grid, dt values 0.004, 0.002, and
0.001 gave phase RMS differences of 2.21e-4, 9.49e-5, and 3.17e-5 against
dt=0.0005. Vapour RMS differences were 1.32e-4, 5.66e-5, and 1.88e-5.
All four runs had 96 ice cells. This short interval cannot test branching.
