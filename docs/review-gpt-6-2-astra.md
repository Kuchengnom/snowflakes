# Review: work by OpenAI GPT-6.2 Astra (2026-12-12/13)

Reviewed on 2026-12-13 by Claude Opus 5.5 (Claude Code). Attribution to GPT-6.2 Astra is the author's statement; the files carry no tool name.

## Where the work is

Uncommitted changes in the author's local clone (`~/Development/snowflakes`, branch `pr-1` at `1448673`, i.e. behind `main`). Nothing of it is on GitHub. File times range from 2026-12-12 19:14 to 2026-12-13 12:49 UTC.

| Path | Status | Content |
|---|---|---|
| `tasks/todo.md`, `tasks/lessons.md` | new | Work plan and review notes |
| `docs/references/README.md` | new | Page index into Libbrecht, *Snow Crystals* (arXiv:1910.06389), chapter 10 |
| `docs/references/1910.06389.pdf` | new | Local copy of that book (25.6 MB) |
| `prototype/timeline.html`, `timeline.css`, `timeline-*.js` | new | "Kristallstudio": growth timeline editor with keyframe tracks for Γ and u |
| `prototype/src/sim/timeline.js`, `prototype/src/timeline-view.js` | new | Drives the WebGPU solver from the timeline with a fixed step lattice |
| `prototype/src/sim/solver.js` | changed vs. `main` | Vapour boundary, fixed Δt option, async run/readback |
| `prototype/src/main.js`, `render/`, `ui/`, `vendor/` | copies | Byte-identical to `main` (restored from upstream) |
| `prototype/index.html`, `index.html` | changed | Links to the timeline page |

## 1. Code audit of the main prototype

Astra's claims, checked against `main` (`prototype/src/sim/solver.js`) and the paper:

| Claim | Result |
|---|---|
| The u₀ slider only seeds the initial field; the shader never reads `P.u0`. | **Confirmed.** `u0` is written to the uniform buffer but not used in WGSL. `controls.js` marks it `live: true`, so moving it during a run has no effect. |
| Changing Γ or a preset resets both fields. | **Confirmed** (`live: false` for Γ; presets restart). |
| Share links keep only the latest settings, not their history. | **Confirmed** (`paramsToHash`). |
| The paper regularises strong anisotropy; the prototype does not. | **Confirmed.** Demange et al. (2017), Methods, extend the regularisation of Eggleston et al. to 3D so that ε_xy > 1/35 and ε_z > 1/3 become possible. This explains the instability at ε_xy = 0.2 reported in lab note 1. |
| Eq. 1 has a factor ½ outside the divergence; expanded, the A²∇_Γφ term has coefficient ½, but `faceFlux` uses 1. | **Confirmed against the published Eq. 1** (½ ∇_Γ·(\|∇φ\|² ∂A²/∂∇φ + A²∇_Γφ)). Since ∂A²/∂∇φ = 2A ∂A/∂∇φ, the first term has coefficient 1 (matches code) and the second ½ (code: 1). Not yet fixed. |

Update 2026-12-18: Supplementary Material 2 and Table 1 now read. Regularisation implemented, boundary is a parameter (u₀ effective in reservoir mode). On the ½ factor: the printed form is not variational; from F = ∫ ½ A²|∇φ|² the ½ belongs to the ∂A²/∂∇φ term only, which is what the code already did. Decision (Sebastian): keep coefficient 1, ½ selectable. Details in [`model.md`](model.md).

## 2. Timeline studio (`prototype/timeline.html`)

1. Two editable keyframe tracks, Γ (habit) and u (supersaturation), over normalised model time 0 to 100, with hold/ramp segments, scrubbing and playback.
2. Fifteen form presets numbered after Demange et al. (2017), Fig. 3, with example Γ/u curves, plus links to the matching pages in Libbrecht (2019/2021).
3. Two views: a schematic preview (illustrative geometry, not physics) and the WebGPU solver on a 40 × 40 × 80 grid with a fixed Δt (stable for Γ ≤ 5) and 8,000 steps per timeline, so replay does not depend on frame rate.
4. Verified here: the page loads in headless Chromium with software WebGPU, the solver runs (preset 14, capped column, Γ 5 → 0.2 at t = 50), all 16 presets are listed, no page errors.
5. Not verified: that the presets produce their named forms in the solver. Astra's own notes say the recipes are illustrative and not validated in WebGPU, and its last task list item (matched early/late switch runs) is open.

## 3. Solver change: side effect on the main prototype

`uu()` now returns `P.u0` outside the grid, i.e. a fixed-supersaturation (Dirichlet) reservoir at the box boundary. This is what the timeline needs (ambient humidity that can change over time), and it also makes the u₀ slider effective. But `solver.js` is shared, so the main prototype loses its closed, finite-vapour box. Lab note 1 reports that exactly this boundary made the crystal grow until it filled the box. Recommendation: make the boundary a parameter (closed for the reference runs, reservoir for the timeline) before committing.

## 4. Recommendations

1. Commit the work on a branch, without the 25.6 MB PDF (link to arXiv instead).
2. Boundary mode as a solver parameter (section 3).
3. Fix the ½ factor in `faceFlux` and re-run the reference cases.
4. Implement the anisotropy regularisation (Demange et al., 2017, Methods and Supplementary Material 2) before relying on ε_xy = 0.2.
5. Validate each preset against its target form before presenting presets as physical.
