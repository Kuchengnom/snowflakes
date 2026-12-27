# Phase-field reference experiments

Serve the repository root with `python3 -m http.server 8734 --bind 127.0.0.1` and open
http://127.0.0.1:8734/tests/phase-reference/ in a WebGPU browser.

The initial values use the fern recipe from
[Demange et al.](https://doi.org/10.1038/s41524-017-0015-1). The paper uses
periodic boundaries and semi-implicit Fourier integration with dt=0.05. Select
Periodic is selected by default and wraps phase and vapour indices on all three axes.
No flux retains the existing clamped indices.
The current solver uses an explicit stencil. The default is a short diagnostic run on a 96 × 96 × 32 grid with dt = 0.001, not a validated reference-scale simulation.
The time-step button calculates a diffusion-only estimate for the selected spacing and Γ. It does not establish stability with strong anisotropy: in an early fern trial, dt ≈ 0.0189 differed substantially from dt = 0.001 by time 0.2.
The paper does not specify the disk half-height, here assumed to be 2 cells.

Run at several time steps and grid sizes with matched physical times. The
projections show the union of positive phase voxels along z. Metrics report
voxel counts, contact on each face, radial extents in grid cells, and the ice bounding box.
The bounding box includes physical extents and center spans using the selected spacing.
Both phase and vapour ranges are checked. The run stops at the first checkpoint
with ice on a grid face. For periodic runs this is a warning that the crystal
may overlap its periodic images. A sixfold
Fourier amplitude measures symmetry, not the presence of side branches.
Inspect the projections and compare with the reference's Figure 1. Download
the JSON to retain parameters and checkpoints. Large runs can take substantial
time and GPU memory. Stop interrupts between batches of up to 50 steps.

The polar regularization selector defaults to `none`. The `sin2` option
requests the solver's sin² polar taper, an approximation that changes the
reference anisotropy near the poles. The selected `polarRegularization` value
is included in the exported parameters. Compare both options at matched times
and resolutions before drawing conclusions about agreement with the paper.

Exploratory measurements and their exact settings are recorded in [results/README.md](results/README.md).
