# Growth history review

- [x] Locate the generator in the checkout and upstream branches.
- [x] Compare its growth rules with SnowCrystals and the referenced model.
- [x] Identify timeline controls and a reproducible verification experiment.

## Review


Audited upstream main at c258f817. Local pr-1 at 1448673 contains the placeholder. Read the upstream controls, time loop and compute shader alongside SnowCrystals (science, morphology and designer crystals) and Demange et al. (equations 1–2 and the numerical methods).

- The vapour slider only seeds the initial field. The WGSL update reads the evolving field and never reads P.u0. Γ and preset selection reset both fields. Share links retain only the latest settings.
- The prototype uses an explicit stencil, closed vapour boundaries and raw angular anisotropy. The paper regularizes strong anisotropy. Its phase equation also places a factor 1/2 outside the divergence of both interface terms. Expanded, the coefficient of A² ∇Γφ is 1/2, whereas faceFlux uses 1.
- Suggested schedule: record holds and ramps in accumulated dimensionless simulation time, preserve both fields, and apply an ambient supersaturation target at the outer vapour boundary. Keep closed runs available as the baseline. Use Γ as a habit proxy until calibrated.
- Proposed verification: with one seed and grid, compare equal-duration high→low→medium and low→high→medium supersaturation schedules at fixed Γ. Record ice radius, thickness and tip structure at matching times. Replay each schedule at different steps per frame and compare fields within numerical tolerance. This experiment requires the proposed controls.
- Verification performed: static source checks of initialisation, shader reads, reset routing, timestep calculation and hash contents. No GPU morphology benchmark was run.

## Timeline concept

- [x] Design a bottom-docked two-track editor and a six-arm sample.
- [x] Build an editable, scrubbable illustrative preview.
- [x] Verify replay, edits, and the sample outline.

### Review

The standalone concept opens at full growth. Three supersaturation pulses grow three pairs of branches on each of six arms in the illustrative model. Chrome checks covered deterministic scrubbing, editing past humidity, deleting a point, sample reset, playback and mobile width. Inspected desktop and phone captures. The recipe is illustrative and has not been validated in WebGPU.

## Timeline dragging and crystal forms

- [x] Fix vertical pointer editing and verify endpoints, keyboard, and touch.
- [x] Expose the 15 illustrated forms with editable example curves and source attribution.
- [x] Download the requested book, check page 384 onward, and verify the integrated controls in a browser.

### Review

Chrome verified vertical endpoint dragging, two-axis interior dragging, unchanged values during horizontal-only dragging, keyboard adjustment and touch dragging. Tested all 15 presets, the visual chooser, playback, reset and the column-to-plate switch. Inspected gallery silhouettes. The diagram families use illustrative geometry. The downloaded book has 523 PDF pages; printed page 384 is PDF page 385. The page index is in docs/references/README.md.

## WebGPU timeline integration

- [x] Restore upstream phase-field solver, mesher and Three.js renderer from c258f817.
- [x] Drive both fields through capped-column growth using timeline conditions, deterministic seeking and replay.
- [x] Verify on WebGPU with matched early- and late-switch runs and check the visible interface.

## Continuation handoff

- [x] Expose closed and reservoir vapour boundaries in the timeline.
- [x] Exercise the 15 GPU presets and report numerical and shape-validation status separately.
- [x] Link the concise continuation plan and verify its APA references.

### Review

Ran all 30 preset/boundary combinations in Chrome and checked the published Eq. 1. Six cases ended with empty or full ice fields. The next acceptance target and APA references are in [the solver handoff](../docs/solver-handoff.md).

## 3D weather demo

- [x] Add a Three.js weather view to the timeline, reachable directly from the project and prototype pages.
- [x] Drive fog from the supersaturation track. Animate the drop, snow contact and powder from the playhead so scrubbing reproduces the same frame.
- [x] Check the landing, moisture response, replay, view switching and narrow layout in Chrome.

### Review

Chrome verified playback and scrubbing, contact at 78%, a changed fog image after editing u, identical frames on replay, and switching between weather, schematic and WebGPU views. Desktop and mobile previews were inspected. The drop is a Three.js illustration with a prescribed trajectory and impact response.

## Timeline downloads and browser saves
- [x] Export the displayed WebGPU crystal as binary glTF, with no scene props or stale frames.
- [x] Save named growth recipes locally and reopen paused with both curves, preset, boundary, view and time restored.
- [x] Check model contents, reload, removal, invalid data and mobile layout in Chrome.

### Review

In the timeline studio, **Speichern & Export** pauses playback. GLB captures the current WebGPU mesh. Named entries store the editable timeline in localStorage for this site and browser. Loading recomputes the frame. The schematic view supports timeline saves only.

Chrome passed `tests/timeline-library.cjs`. Preset 14 at 4% yielded identical 736-triangle GLBs before and after reload. Playback pause, deletion, damaged entries, blocked storage and the 390 px layout were checked. This checks export fidelity, not the physical accuracy of the solver.

## Project log and draft PR
- [x] Review the log entry and confirm the remote base and scope.
- [x] Verify the studio and inspect staged files before publishing.
- [x] Open a draft PR and confirm the remote changes.

### Review

Draft PR #8 targets current main. Verified the remote head matches local commit 29a978c and includes 21 files. The site build rendered the log, JavaScript and whitespace checks passed, and Chrome verified GLB export and browser saves in the isolated copy. The original checkout stays on pr-1.

## PR #8 conflict resolution
- [x] Reconcile the model notes and solver APIs with main while preserving timeline replay.
- [x] Check the merged site, solver and browser export.
- [x] Push to the existing branch and verify GitHub mergeability.

### Review

GitHub confirmed clean and mergeable at 011ee68 against 5b391e8. Site build, standalone solver, Γ timing, browser save and GLB replay passed. The same six of 30 preset field checks failed. The PR remains open.

## Snowflakes as a time-based Solana artwork
- [x] Check the current concept and artist references, distinguish vision from tested claims.
- [x] Write the artist-led concept, visual walkthrough and separate program design.
- [x] Rehearse a local mint and export a viewer-based media package, without public transactions.
- [x] Test lifecycle rules, inspect the outcome and record verification limits.

### Review

Reviewed the concept from main ef2321d. Kept the older pr-1 checkout intact and used an isolated merged source tree for the study. The site build, six Node tests, Chrome library and ZIP tests, five stage controls, 2,884-triangle replay and the receipt-to-asset digests passed. The first mint used three local LiteSVM transactions and synthetic weather. No public deployment or custom program execution. The dependency audit flagged three high and six moderate findings. Review before any use with real assets.

## First mint PR
- [x] Compare the rehearsal files with latest main, preserve the existing log design.
- [x] Separate the synthetic rehearsal from the seven-day local weather proposal.
- [x] Build and test the isolated PR, verify log rendering and GitHub mergeability.

### Review

Draft PR #9 was clean and mergeable at 8fa0bb0 against latest main ef2321d. Site build, log rendering, study link, six Node tests, score reproduction and Chrome library/ZIP replay passed. Four equal 42-hour observation windows are proposed. Study 01 remains synthetic.

## English project README
- [x] Lead with the artwork and the seven-day experience.
- [x] Show the study, distinguish the rehearsal from the planned edition and check the links.

### Review

Checked all repository paths against the working files and the first mint branch. The public studio, lab notes and log returned HTTP 200. Study 01 is linked through repository files because the public study page returned HTTP 404. README whitespace check passed.

## Sample crystal settings and 3D view

- [x] Trace the existing sample curves, simulation and rendering; identify the cause of the blob.
- [ ] Provide clear sample starting settings and refine the 3D result using evidence from the solver.
- [x] Verify sample selection and actual rendered output, and document remaining limitations.

### Review

The gallery now displays editable Γ and u recipes and distinguishes the illustrations from actual simulation. Closed boundary preset 9 starts by default. Chrome showed a rounded plate, not a validated hexagonal crystal. Preset 14 stopped at boundary contact at 44.3%, before its 50% habit switch. The renderer now reports that truncation and pauses playback. A visually convincing dendrite and validated 3D forms remain open: the shared seed, weak anisotropy and finite grid require solver work and convergence tests.

## Branched 3D snowflake

- [x] Establish a reproducible baseline and identify solver changes needed for six-fold branching.
- [x] Implement and tune one explicit, editable example without disguising schematic geometry as simulation.
- [x] Validate the example’s replay, boundary clearance, domain sensitivity and rendered mesh; document the limits of its planar growth model.

### Review

The phase-field corrections and larger WebGPU runs still yielded filled plates; a fully 3D branched phase-field result remains open. Added a distinct planar Reiter cellular model with extruded 3D viewing, linked from the studio. The α=1, β=0.5, γ=0.0001, 1,100-step example yields 5,695 ice cells without boundary contact and agrees cell-for-cell on radius-110 and radius-120 domains. Node tests checked replay, symmetry and mesh closure. Chrome verified the live branched view, stage slider, reset, rotation and studio link. The existing Chrome library and export regression passed after the shader changes. See docs/solver-handoff.md for numerical limitations and saved-recipe replay changes.

## Reference 3D phase-field dendrite

- [x] Audit the paper's equations, initialization and numerical scheme against the implementation.
- [ ] Develop a reproducible 3D phase-field run that grows recognizable primary and side branches inside the domain.
- [ ] Verify field validity, actual 3D morphology, timestep/grid and boundary sensitivity, and comparison with the published reference; document limits.
- [ ] Integrate the validated example into the existing studio and verify replay and rendering.

### Review

The reference request remains open. Added periodic boundary indexing and an opt-in sin² polar taper with an analytic derivative, both explicitly separate from the published formula. GPU stencil, equatorial equality, short-time timestep and independent CPU/GPU checks passed; the CPU fixture now has a stale-data check. A periodic fern trial remained a broad plate through t=100 and touched a face at t=150. Combined dx/dt refinement shows substantial local differences. An isolated conservative flux-averaging trial did not justify adoption. Added a small, unvalidated CPU pseudo-spectral prototype with linear and short-time tests. See `docs/solver-handoff.md` and `tests/phase-reference/results/` for exact settings and remaining work.

## Spectral 3D solver continuation

- [ ] Audit spectral equations, stability, reference settings and feasible performance.
- [ ] Develop and test a reproducible nonlinear 3D spectral growth calculation.
- [ ] Compare growth stages, boundary clearance and numerical refinements against the reference; record remaining differences.
- [ ] Integrate only a substantiated branched 3D result in the demo and verify the actual view.

## Lokale Lab Note und Commits

- [x] Ergebnisse, Vergleichsparameter und offene Grenzen in einer Lab Note festhalten.
- [x] Zusammengehörige Solver-, Demo- und Testdateien prüfen und lokal committen.
- [x] Commit-Inhalt und Arbeitsverzeichnis kontrollieren.

### Review

Lab Note und Solver-Arbeiten lokal in 1e8f8ed und 96e4393 gesichert. Andere bestehende Änderungen bleiben uncommittet. Ein validierter verzweigter 3D-Phasenfeldkristall ist weiterhin offen.

## Spektralsolver: Fortsetzung am 22. Dezember

- [x] Referenzgleichungen, numerische Annahmen und bisherige Ergebnisse erneut prüfen.
- [x] Die Winkelableitung unabhängig numerisch prüfen und die Prüfung automatisieren.
- [ ] Reproduzierbare Wachstumsläufe und aussagekräftige Verfeinerungs- und Randprüfungen durchführen.
- [ ] Ergebnisse und Grenzen dokumentieren; nur eine validierte 3D-Form als Demo-Preset übernehmen.
- [x] Die drei vom Nutzer genannten Projekte auf Modell, Quellen und Lizenz prüfen; Referenzen im README würdigen und Schneefall als späteren Punkt festhalten.

### Review

Großer 3D-Lauf bis t=75: sechs Lappen, keine überzeugenden Seitenäste. Unglättete Poloption ergänzt; CPU/GPU- und Zeitschrittunterschiede zeigen offene Singularitäts- und Konvergenzprobleme. Lab Note, Ergebnisse und Tests in ec8000d lokal gesichert. README-Quellenangabe bleibt mit den vorherigen README-Änderungen uncommittet. Das validierte 3D-Demo-Preset bleibt offen.

## Bestehende Arbeiten lokal sichern

- [x] Offene Dateien prüfen und thematisch zuordnen.
- [x] Konzept, Dokumentation und Referenzmaterial separat committen.
- [x] Lokale Mint- und Score-Werkzeuge samt Experiment-Log prüfen und committen.
- [x] Arbeitsnotizen und aktualisiertes README sichern und den Git-Status kontrollieren.

### Review

Konzept und Referenzen in 89b5308, lokale Mint-Probe in 430bd4f und README in 06ab955 gesichert. Je drei Score- und Mint-Tests bestanden. Der verzweigte, gegen das Referenzmodell validierte 3D-Phasenfeldkristall bleibt offen.

## Polsingularität und 3D-Spektralsolver weiter untersuchen

- [x] Referenz-Regularisierung und bisherige Flussformel unabhängig prüfen.
- [x] Eine mathematisch begründete Polbehandlung implementieren und gegen Ableitungen und CPU/GPU-Referenzen testen.
- [ ] Wiederholbare Wachstumsversuche durchführen; echte 3D-Form, Randabstand und Zeitschritt-/Gitterempfindlichkeit mit der Referenz vergleichen.
- [ ] Ergebnisse, Grenzen und Reproduktionsparameter dokumentieren und lokale Commits erstellen; nur validierte Formen als Demo-Preset ausweisen.

### Review

Experimentelle Polkappe und Präzisionsprüfung in 3428423, Flusssteifigkeitsdiagnose in 264a074 und frühe GPU-Vergleiche in 158732c gesichert. Breite Polkappe erreicht t=50 nur als geschlossene Platte und mit einer Zelllage z-Randabstand. Kein validierter verzweigter 3D-Kristall; Referenzsupplement und 3D-Regularisierung bleiben offen.

## PR #14 integration
- [x] Preserve current main and review unique changes on pr-1.
- [x] Integrate independent growth experiments, English README and research notes.
- [x] Test site, light/dark mode, mobile fallback, timeline and numerical checks.
- [ ] Update the PR branch and verify mergeability.

### Review

The integrated build retains the shared solver, system theme, mobile controls and Study 01 fallback. The research solver has a separate module. Chrome checks covered desktop themes and persistence, emulated phone layouts, the WebGL fallback, schematic view, branched example, grid contact, five WebGPU suites, saves, ZIP and GLB replay. The static site built. All 13 Node and 16 Python checks passed. The full 30-run preset suite reproduced the six known field failures on main. No physical iPhone test or new long-duration research run was performed.
