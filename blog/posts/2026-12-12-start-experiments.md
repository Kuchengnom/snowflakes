---
title: Growing Snow Crystals in the Browser
subtitle: First experiments with a three-dimensional phase-field model on WebGPU
type: Lab note 1
authors:
  - Sebastian Haase
date: 2026-12-12
lang: en
description: A first browser implementation of the Demange et al. (2017) phase-field model reproduces hexagonal plates and columns. The paper's in-plane anisotropy of 0.2 makes the explicit solver unstable.
keywords:
  - snow crystals
  - phase-field model
  - WebGPU
  - generative art
  - reproducibility
abstract: |
  Snowflakes is an open art and science experiment that grows snow crystals from a physical model and will later drive the model with blockchain data. In this first lab note, we implemented the three-dimensional phase-field model of Demange et al. (2017) as an explicit finite-difference solver in WebGPU compute shaders and render it with three.js. With a reduced in-plane anisotropy of ε<sub>xy</sub> = 0.05, the solver grows a faceted hexagonal plate at Γ = 0.4 and a hexagonal column at Γ = 3.0. These are the two basic habits in the paper. With the paper's own value ε<sub>xy</sub> = 0.2, the explicit scheme becomes unstable and ice forms throughout the volume. We did not reach dendritic branching. The note lists where the prototype departs from the reference model and what has to change before blockchain data can drive it.
---

## Introduction

Snow crystals take their shape from the conditions in which they grow. Temperature decides whether a crystal becomes a flat plate or a column, its habit, and the supersaturation of water vapour decides how far its edges branch (Libbrecht, 2005). Every crystal has its own growth history and ends up unique. A small set of physical parameters still governs it.

The Snowflakes project borrows this idea. In the laboratory, humidity, temperature and time control growth. In a later step, data from a blockchain will take that role, and the same data will then always grow the same crystal. Before any data mapping, the growth model has to run in a web browser, fast enough to watch and fully reproducible. Reproducibility is the property the art project depends on.

Several models of snow crystal growth exist, among them the mesoscopic cellular automaton of Gravner and Griffeath (2009). We follow the phase-field model of Demange et al. (2017). It is three-dimensional and reproduces the main habits of the Nakaya diagram with one set of equations. Each of its few parameters has a physical meaning. This note contributes a browser implementation of that model, three documented runs, and a list of where it still departs from the reference.

## Model

The model tracks two fields on a regular grid. The phase field φ is +1 in ice and −1 in vapour, and the second field u is the reduced supersaturation of the vapour. The phase field evolves under an anisotropic surface energy and is driven by u. The vapour diffuses and is consumed where ice forms. The formulation builds on the thin-interface phase-field method of Karma and Rappel (1996), and from there we take the relation D̃ = 0.6267 λ between diffusion constant and coupling.

The surface tension carries two anisotropy terms. The sixfold term ε<sub>xy</sub> acts in the basal plane, and ε<sub>z</sub> sets the balance between basal and prismatic faces. A kinetic factor is weighted by Γ, the anisotropy of growth along the c-axis. Γ stands in for temperature: below 1 it favours plates, above 1 it favours columns (Demange et al., 2017). The full equations as we transcribed them are in [`docs/model.md`](https://github.com/Kuchengnom/snowfalkes/blob/main/docs/model.md).

Table: Model parameters and the values reported by Demange et al. (2017)

| Symbol | Meaning | Paper |
|---|---|---|
| Γ | Growth anisotropy along the c-axis, temperature proxy | 0.4 for plates, 3.0 for columns |
| u₀ | Initial supersaturation, humidity | 0.3 to 0.8 |
| L<sub>sat</sub> | Attachment rate | 1.0, for some habits 1.6 and 1.8 |
| ε<sub>xy</sub> | Sixfold in-plane anisotropy | 0.2 for Γ < 1, 0.1 for Γ ≥ 1 |
| ε<sub>z</sub> | Basal/prismatic anisotropy | per habit |
| λ | Coupling constant | 3.0 |

*Note.* Table 1 of the paper gives ε<sub>z</sub> per habit. We have not yet transcribed these values.

## Implementation

Demange et al. (2017) solve the model with a semi-implicit Fourier-spectral scheme on periodic grids, and their plate grid has 400 × 400 × 64 cells. Our prototype deviates from this in four ways, all aimed at a small first version that runs fully in the browser.

1. We use explicit finite differences on the GPU. WebGPU compute shaders update both fields (Ninomiya et al., 2026). The time step sits at the diffusion stability limit, Δt = 0.8 Δx² / (4 D̃ (2 + Γ²)).
2. Zero-flux Neumann boundaries replace the periodic ones. The total amount of vapour is finite, as in the paper.
3. Our grids are smaller, with 64 to 160 cells per horizontal axis instead of 400.
4. The seed is a flat disc with a radius of 6 to 8 cells and a half-height of 2 to 3 cells.

The plate grid of run A has 128 × 128 × 32 cells, about one cell for every 20 cells of the paper's plate grid. Surface nets extract the ice surface φ = 0 on the CPU every eight frames, and three.js displays it. The URL stores all parameters, so a link reproduces a run. The source code is in [`prototype/`](https://github.com/Kuchengnom/snowfalkes/tree/main/prototype). We made all runs in headless Chromium with the software WebGPU backend SwiftShader and have not tested a hardware GPU yet.

## Results

Table: Runs reported in this note

| Run | Γ | u₀ | ε<sub>xy</sub> | ε<sub>z</sub> | Grid | Δt | Steps | Ice fraction |
|---|---|---|---|---|---|---|---|---|
| A, plate | 0.4 | 0.6 | 0.05 | 0.05 | 128 × 128 × 32 | 0.0315 | 1,200 | 12.16 % |
| B, column | 3.0 | 0.5 | 0.05 | 0.05 | 64 × 64 × 128 | 0.0062 | 1,520 | 3.14 % |
| C, unstable | 0.4 | 0.6 | 0.20 | 0.05 | 96 × 96 × 32 | 0.0315 | 520 | 21.43 % |

*Note.* All runs use L<sub>sat</sub> = 1.0, λ = 3.0 and Δx = 0.8. Ice fraction is the share of grid cells with φ > 0 at the last step.

### Plates

With Γ = 0.4 the crystal grows as a thin hexagonal plate (Figure 1). Its faces are slightly concave, and the corners are sharper than the faces. This matches the onset of corner-led growth, which turns into branching at higher supersaturation (Libbrecht, 2005). We repeated the run with ε<sub>xy</sub> = 0.02 under otherwise equal conditions and got a smooth hexagonal plate without concave faces.

![Top view of a hexagonal plate with slightly concave faces, white on a dark background, with the parameter panel on the right](../img/2026-12-12-plaettchen-exy005.png "Hexagonal plate grown at Γ = 0.4 and ε<sub>xy</sub> = 0.05, run A")

*Note.* Top view after 1,200 steps at t = 37.8. The panel on the right shows the parameters of the run.

### Columns

With Γ = 3.0 the same equations grow a column along the c-axis (Figure 2). Its cross-section is roughly hexagonal, and its ends are slightly hollow. Γ switches between the plate and column habits in the same way as in the reference model (Demange et al., 2017). One parameter changes the habit.

![Side view of a short hexagonal column with slightly hollow ends, white on a dark background](../img/2026-12-12-saeule-gamma3.png "Hexagonal column grown at Γ = 3.0, run B")

*Note.* Side view after 1,520 steps at t = 9.4.

### Instability at the paper's anisotropy

Demange et al. (2017) use ε<sub>xy</sub> = 0.2 for plates, and with this value our explicit scheme fails. Within a few hundred steps, ice appears throughout the volume instead of at the seed. After 520 steps the ice fraction reaches 21 % (Figure 3). In our tests the solver stayed stable up to ε<sub>xy</sub> = 0.05.

![Irregular ice clumps filling the simulation box, white on a dark background](../img/2026-12-12-instabil-exy02.png "Spurious ice formation at ε<sub>xy</sub> = 0.2, run C")

*Note.* Side view after 520 steps at t = 16.4. The structure is a numerical artefact, not a crystal. We keep the image because it shows what a failed run looks like.

The likely cause is the strength of the anisotropy. A sixfold surface energy of the form 1 + ε cos 6θ has the interface stiffness 1 − 35 ε cos 6θ. Above ε = 1/35 ≈ 0.029 the stiffness turns negative for some orientations, and the crystal develops missing orientations. Demange et al. (2017) state this limit and extend a regularisation for missing orientations to three dimensions. This lets them use ε<sub>xy</sub> > 1/35 and ε<sub>z</sub> > 1/3. Our prototype has no such regularisation. Since 0.05 is also above this limit, the stiffness argument alone does not explain where our solver fails; we have not examined this further.

### Unbounded growth with a fixed boundary

An earlier version held u fixed at the outer boundary. The crystal then never stopped growing and filled the box. A closed boundary limits the vapour as in the paper, and growth slows and then stops.

### Post-hoc code review

After these runs, a second AI model reviewed the prototype and found two further deviations from the reference model (see the AI-use disclosure). We confirmed both findings against the solver source and the published equations.

1. Eq. 1 of Demange et al. (2017) puts a factor ½ in front of the divergence of both interface terms. Since ∂A²/∂∇φ equals 2A ∂A/∂∇φ, the anisotropic term keeps the coefficient 1, but the A²∇<sub>Γ</sub>φ term should have ½. The prototype uses 1 for both.
2. The supersaturation u₀ only sets the initial vapour field, and the shader never reads it again. The control suggests a live effect, but changing u₀ during a run does nothing.

We made runs A to C before these findings and have not repeated them yet.

## Discussion

The prototype reproduces the two basic habits of the model, plates and columns, from one set of equations by changing Γ. The dendritic and sectored habits are still missing, and these are the habits that make snow crystals visually interesting. We see two likely reasons, neither tested yet. The in-plane anisotropy has to stay four times lower than in the paper, and the grids are about three times smaller per axis than the reference.

For the art project, reproducibility matters as much as shape. URL parameters make a run repeatable on the same machine, but floating-point results on different GPUs may still diverge over thousands of steps. We have not tested this yet.

The note has four limitations.

1. The solver deviates from Eq. 1 of the reference model by a factor of ½ in the interface term, and u₀ has no effect after the start (Section 4.5). Runs A to C may change once both are fixed.
2. All runs used a software renderer. Timing and stability on real GPUs are unknown.
3. ε<sub>z</sub> was 0.05 in all runs instead of the per-habit values from the paper.
4. We found the stability limit for ε<sub>xy</sub> by trial, not by analysis, and it contradicts the stiffness limit of 1/35 (Section 4.3).

## Next steps

1. Implement the regularisation described by Demange et al. (2017) to make ε<sub>xy</sub> = 0.2 usable. Correct the ½ factor in the interface term.
2. Test on hardware GPUs with grids closer to the paper, to reach dendritic growth.
3. Transcribe Table 1 of Demange et al. (2017) to use the published ε<sub>z</sub> values.
4. Check reproducibility across GPUs before we map any blockchain data to parameters.

## References {-}

Anthropic. (2026). *Claude Opus 5.5* [Large language model]. https://www.anthropic.com/news/claude-opus-5-5

Demange, G., Zapolsky, H., Patte, R., & Brunel, M. (2017). A phase field model for snow crystal growth in three dimensions. *npj Computational Materials, 3*, Article 15. https://doi.org/10.1038/s41524-017-0015-1

Gravner, J., & Griffeath, D. (2009). Modeling snow-crystal growth: A three-dimensional mesoscopic approach. *Physical Review E, 79*(1), Article 011601. https://doi.org/10.1103/PhysRevE.79.011601

Karma, A., & Rappel, W.-J. (1996). Phase-field method for computationally efficient modeling of solidification with arbitrary interface kinetics. *Physical Review E, 53*(4), R3017–R3020. https://doi.org/10.1103/PhysRevE.53.R3017

Libbrecht, K. G. (2005). The physics of snow crystals. *Reports on Progress in Physics, 68*(4), 855–895. https://doi.org/10.1088/0034-4885/68/4/R03

Libbrecht, K. G. (2019). *Snow crystals* (arXiv:1910.06389v2). arXiv. https://doi.org/10.48550/arXiv.1910.06389

McAdoo, T., Denneny, S., & Lee, C. (2025, September 9). *Citing generative AI in APA Style: Part 1—Reference formats*. APA Style. https://apastyle.apa.org/blog/cite-generative-ai-references

Ninomiya, K., Jones, B., & Blandy, J. (Eds.). (2026). *WebGPU* (W3C Candidate Recommendation Draft, 16 November 2026). World Wide Web Consortium. https://www.w3.org/TR/webgpu/

OpenAI. (2026). *GPT-6.2 Astra* [Large language model]. https://openai.com/index/introducing-gpt-6-2-astra-sol

## AI-use disclosure {-}

We used generative AI tools in this project and disclose them here following APA Style guidance on generative AI (McAdoo et al., 2025).

Claude Opus 5.5 (Anthropic, 2026), used through Claude Code, wrote the prototype: the WebGPU solver, the surface-nets mesher, the three.js scene and the controls. It transcribed the model equations from Demange et al. (2017) into `docs/model.md`. It ran the experiments in a headless browser, produced the screenshots in Figures 1 to 3 and drafted the experiment notes. It built this blog, drafted this lab note from the notes and located the references. It checked every DOI above against its Crossref or arXiv record.

GPT-6.2 Astra (OpenAI, 2026) audited the prototype against Demange et al. (2017) after the runs reported here. It found the missing anisotropy regularisation, the ½ factor in the interface term and the unused u₀, see Section 4.5. It built a separate timeline editor that varies Γ and u over time, with form presets and page references to Libbrecht (2019). The editor is not yet published. Claude Opus 5.5 checked the findings against the source code and the paper before we included them. The details are in [`docs/review-gpt-6-2-astra.md`](https://github.com/Kuchengnom/snowfalkes/blob/main/docs/review-gpt-6-2-astra.md).

The project idea, the choice of the reference model, the research questions and all decisions on direction are the author's, and the author is responsible for the published content. A full log of AI contributions is in [`docs/ai-use.md`](https://github.com/Kuchengnom/snowfalkes/blob/main/docs/ai-use.md).
