# Review: lab note 2 and the OpenAI solver work of 21 to 25 December

Reviewed on 2026-12-29 by Claude Opus 5.6 (Claude Code). An earlier Claude model wrote the solver and drafted the note, so this is not an independent peer review. The OpenAI work is attributed as recorded in `ai-use.md`. No simulation was repeated.

## Findings on lab note 2

1. **The regularisation claim is too broad.** The note reports a minimum in-plane stiffness of 0.00 "over all orientations". The check (`tools/check-anisotropy.mjs`) covers A + ∂²A/∂θ² at φ ≥ 10° from the c-axis. It does not cover the full three-dimensional flux. The OpenAI diagnostic (`tests/phase-spectral/stiffness-scan.md`) found negative flux stiffness in the experimental solver. A separate check of the public solver's formula found it there too, away from the basal plane (table below).
2. **The cause of the instability is not isolated.** Runs A and B differ in grid, time step and coefficient. `model.md` also lists a run at the old time step, with regularisation and coefficient ½, that had no stray ice up to t = 18. The note omits it. The time step remains a likely cause, but "not mainly from the missing regularisation" is stronger than the evidence.
3. **The missing side branches need an update.** The later spectral runs also show none: up to t = 75 on 256 × 256 × 128 cells and up to t = 50 with the wide polar cap. They use a modified model and other parameters (u₀ = 0.8, L_sat = 1.6), so they do not explain run D.

**Table 1.** Smallest eigenvalue of the symmetrised flux Jacobian, regularised, ε_xy = 0.2, ε_z = 0.05, Γ = 0.5

| Orientations sampled | Coefficient 1 (lab note 2) | Coefficient ½ (as printed) |
|---|---|---|
| Basal plane, φ = 90° | 0.00 | −0.36 |
| φ ≥ 60° | −0.31 | −0.70 |
| φ ≥ 30° | −2.79 | −3.23 |
| φ ≥ 10° | −29.9 | −30.4 |

*Note.* Finite differences on unit gradients, 41 polar angles (2 for the basal plane) by 61 azimuths over 60°. Sampled values, not a proof.

In the basal plane, only coefficient 1 removes the negative stiffness. This supports the author's decision to keep it. Near the c-axis the values grow because cos 6θ is undefined there.

Confirmed by recalculation: K ≈ 10.6, Δt = 0.0107, t = 102 after 9,500 steps, 541 s at 57 ms per step, and about 180 million cell updates per second.

## Findings on the OpenAI work

1. The 16 tests in `tests/phase-spectral` pass, as do the seven Node tests for anisotropy, metrics, polar gradient and the Reiter model. The mint-lab test did not run because the `litesvm` package was not installed. The WebGPU pages were not run.
2. The reports state their limits: a modified polar model, no demonstrated convergence, and no validated 3D dendrite.
3. The log of 22 December says the method of Supplementary Material 2 could not be verified. The repository already implements it in `prototype/src/sim/anisotropy.js`. The spectral solvers should be compared with that version.
4. The spectral solvers use the printed coefficient ½, while the public solver uses 1. Their shapes are therefore not directly comparable with run D.

## Suggested wording for the author

1. Method, Regularisation: "A numerical check at least 10° away from the c-axis gave a minimum in-plane stiffness A + ∂²A/∂θ² of −6.05 before and 0.00 after regularisation for ε<sub>xy</sub> = 0.2 and ε<sub>z</sub> = 0.05. The full three-dimensional flux still has negative stiffness outside the basal plane."
2. Discussion, first sentence: "The time step likely caused the instability of lab note 1, but runs A and B also differ in grid and coefficient."
