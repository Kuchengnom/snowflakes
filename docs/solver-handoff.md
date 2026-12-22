# Snow-crystal solver and timeline handoff

**Next milestone.** Grow preset 14, the capped column, entirely inside the simulation box. Moving the Γ switch should change how long the column grows before plates widen at both ends. Libbrecht (2021, pp. 423–425) describes the observed form. Demange et al. (2017, Table 1 and Fig. 3) give the simulation reference.

## Earlier solver decisions

This table records the original audit. The 20 December updates below supersede its anisotropy and equation findings.

| Finding | What to carry forward |
| --- | --- |
| **Live supersaturation** | In the original prototype, u₀ initializes the vapour field and moving the slider during growth has no effect. The studio now exposes **Dampfrand**. **Geschlossen** (default) retains the finite vapour supply. **Reservoir** applies the animated u value to vapour samples just outside the grid. Interior vapour still evolves by diffusion and uptake. |
| **Growth reaches the box** | A reservoir can continue feeding a crystal until it reaches the boundary. A closed box can also be too small. Surface Nets pads the grid with vapour, so even a box full of ice renders as a closed mesh. Check boundary voxels directly. Compare both modes with the same seed, grid, duration and schedule before attributing a shape to Γ. |
| **Surface anisotropy** | The explicit prototype becomes unstable at ε_xy = 0.2. It omits the strong-anisotropy regularization used by Demange et al. (2017). This is a plausible explanation. Isolate it by repeating the same run with regularization enabled and checking convergence at smaller grid spacing and time steps. |
| **Equation 1** | In the published equation, ½ multiplies the whole interface-flux divergence. Expanding the derivative of A² cancels the ½ for the derivative term. The remaining A² ∇Γφ term retains ½. The shader’s `faceFlux` gives that term coefficient 1. Add an isotropic stencil test (A = 1, Γ = 1) before changing the coefficient and rerunning the presets (Demange et al., 2017, Eq. 1). |

## Run the preset check

From the repository root, run `python3 -m http.server 8734 --bind 127.0.0.1` and open [the WebGPU regression page](http://127.0.0.1:8734/tests/webgpu-presets/) in a WebGPU-capable browser. The suite reads the studio’s actual preset tracks. Keep its numerical result and its boundary-contact result when comparing changes.

**Chrome baseline, 40 × 40 × 80 cells, 8,000 steps.** All 30 runs completed. Six failed the field check. The hollow prism (13) lost all ice in both modes. With a reservoir, the needles (11–12) and capped columns (14–15) filled all 128,000 cells. In closed mode, preset 14 still reached the wall at 86,866 ice cells. Only presets 4–10 retained ice clear of the walls at the final closed-mode snapshot. A field-check pass alone does not establish a correct crystal shape.

## Acceptance and next work

1. **Establish the capped-column baseline.** Run Γ = 5 → 0.2 with an early and a late switch. Check equality before the first switch, divergence afterward, clearance from all six faces, and reproducibility on replay. Measure the central cross-section and the widest cross-section near each end. Repeat on a larger grid to check boundary sensitivity.
2. **Validate the remaining presets by family.** The 15 form choices supply Γ and u curves. Several share the same curves. Demange et al. (2017) also vary L_sat, ε_z and the starting crystal arrangement. Add the missing distinctions before accepting, for example, a needle bundle or a twelve-armed star. Use Libbrecht’s field guide (2021, pp. 384–441) for the corresponding physical features.
3. **Accept a form** when its growth sequence, silhouette and dimensions agree with its reference and persist on the larger grid.

## References

Demange, G., Zapolsky, H., Patte, R., & Brunel, M. (2017). A phase field model for snow crystal growth in three dimensions. *npj Computational Materials, 3*, Article 15. https://doi.org/10.1038/s41524-017-0015-1

Libbrecht, K. G. (2021). *Snow crystals* (Version 2) [Preprint]. arXiv. https://doi.org/10.48550/arXiv.1910.06389

## Branched example and solver update (20 December)

The studio links to `prototype/branched.html`, a separate planar cellular model after Reiter (2005). It computes the ice pattern on a hexagonal grid and displays each frozen cell as a thin prism; the thickness is an illustrative extrusion, not a simulated third growth dimension. Its reproducible example is α = 1, β = 0.50, γ = 0.0001, 1,100 iterations and a radius-110 grid. It contains 5,695 frozen cells and does not reach the boundary. Radius 120 gives the same frozen cells; radius 90 reports boundary contact. The example is not controlled by the phase-field Γ/u timeline. Run `node --test tests/reiter.test.mjs` for replay, symmetry, domain and mesh checks.

The phase-field solver now applies the ½ coefficient in Eq. 1's A² gradient flux and the paper's horizontal missing-orientation treatment. This changes results of previously saved phase-field recipes; saved timelines contain parameters rather than frozen solver versions. The vertical missing-orientation treatment is not implemented. The azimuth remains singular near the poles, and the explicit timestep bound has not been proven stable for strong anisotropy.

A Chrome WebGPU trial using Γ = 0.5, u = 0.7, Lsat = 1, εxy = 0.2, εz = 0.05, a 224 × 224 × 48 grid with dx = 0.8, a radius-8, half-height-1 seed, closed boundaries and dt ≈ 0.0189 remained finite and clear of grid faces to time 90. Its projection was still a filled plate, not a dendrite. A 128 × 128 × 40 comparison at time 55 changed ice volume by about 4% when dt was halved. This is not a spatial convergence study or a validated three-dimensional dendrite. Polar taper trials changed the field substantially and did not produce branches; no taper was adopted.

Reiter, C. A. (2005). A local cellular model for snow crystal growth. *Chaos, Solitons & Fractals, 23*(4), 1111–1119. https://doi.org/10.1016/j.chaos.2004.06.071


## Three-dimensional phase-field investigation (continued 20 December)

The full 3D dendrite remains unvalidated. The reference's Fig. 1 uses the fern parameters Γ=0.5, u₀=0.8, Lsat=1.6, εxy=0.2 and εz=0.05; its horizontal simulations use periodic boundaries, dx=0.8 and a semi-implicit Fourier-spectral method. This implementation remains an explicit finite-difference method.

The raw horizontal anisotropy is undefined at the vertical poles. With a 32×32×16 grid, dx=0.8 and a smooth seed with radius 8 and half-height 2 cells, at t≈0.2 the untapered run with dt≈0.0189 produced a 10.4-unit z ice extent; dt=0.001 produced 4.8 units. The diffusion-only timestep estimate is therefore not a stability guarantee. Phase clipping can conceal overshoot. An isolated no-clamp trial did not remove the long-run sensitivity.

An **experimental**, opt-in `polarRegularization: 'sin2'` attenuates the horizontal anisotropy to zero at the poles while retaining it at the equator. Its analytic derivative avoids a small finite-difference angular increment. This changes the reference equation away from the equator and is not an exact implementation of the paper. Short-run GPU timestep refinement passes, but at t=50, dx=0.8 on a 160×160×48 grid, successive dt refinements 0.00125→0.000625→0.0003125 still yielded phase RMS differences 0.0216 and 0.0124, with 1,098 and 679 changed voxel signs, respectively. All runs were finite and clear of grid faces; the projections remained broad plates. These comparisons used no-flux boundaries and the smooth radius-8, half-height-1 seed.

A separate combined spatial and temporal refinement at t=5 used equal physical domains and seeds: 64×64×24, dx=0.8, dt=0.00125 versus 128×128×48, dx=0.4, dt=0.0003125. Positive-phase voxel volume changed from 1,634.3 to 1,888.6 W₀³. Both runs were finite and clear of all faces. See [the recorded measurements](../tests/phase-reference/results/README.md) for settings, sampling method and limits.

Periodic wrapping is available to experiments via `boundaryMode: 'periodic'`; it is not the default in the existing timeline. Independent WebGPU Fourier-mode stencil checks cover both fields and all periodic faces. The float64 CPU implementation and WebGPU agree within 5e-6 maximum absolute error through 100 short steps for the same modified stencil and periodic small-grid case. This checks implementation consistency, not physical accuracy. Run instructions are in `tests/phase-cpu/README.md`, `tests/phase-reference/README.md`, and `tests/polar-regularization/README.md`.

The local periodic fern run with the experimental taper reached t=100 without face contact but produced a broad plate with two pronounced horizontal tips and shorter remaining directions, rather than the developed six-arm reference shape. At t=150 one positive-phase voxel touched a grid face; the run stopped. Its [measurements and assumptions](../tests/phase-reference/results/README.md) are recorded separately. A three-level combined dx/dt comparison at t=1 showed decreasing phase RMS differences, but the largest local discrepancy stayed around 0.24–0.27; it does not validate later morphology.

A small CPU pseudo-spectral split has been started in `tests/phase-spectral/` as a research prototype. It is not the authors' unpublished splitting: it uses the sin² taper, a constant implicit Laplacian split and real-valued Fourier derivatives without de-aliasing. It passes a Fourier derivative test, a linear vapor-mode test and short-time dt refinement. It has not been tested for nonlinear growth at the reference scale or connected to the studio. It should not be used as evidence of a validated dendrite.

## Spectral polar investigation (22 December, continued)

The experimental CPU and WebGPU spectral solvers now offer a smooth polar cap
as well as the earlier sin² and untapered modes. The cap matches the existing
angular energy outside its chosen polar region, but it is a model modification,
not a verified implementation of the paper's supplementary method. Short
CPU/GPU consistency and seed-precision checks improved, while the actual phase
flux still has sampled negative principal stiffness outside the cap. The
horizontal missing-orientation treatment does not by itself guarantee
ellipticity for this flux. See [the lab note](../log/2026-12-22-polsingularitaet.md)
and [the stiffness diagnostic](../tests/phase-spectral/stiffness-scan.md) for
methods and limits. A branched, reference-validated 3D demo remains open.
