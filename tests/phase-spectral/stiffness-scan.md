# Sampled angular-energy stiffness

Run `python3 tests/phase-spectral/stiffness_scan.py --output /tmp/stiffness.json`.
For unit directions p the script evaluates W(p)=A(p)²|p|²/2 using the
implemented angular function. It differentiates its analytic gradient
A²p+|p|²A∂A/∂p by centered finite differences, symmetrizes the resulting
Hessian, and finds the lower eigenvalue after projection onto the unit
sphere's two tangent directions. The isotropic check gives 1 to numerical
precision. The scan is a discrete directional diagnostic; it is not a proof
of global convexity and is not the full linearization of the Γ-scaled PDE.
The angular grid is not area-weighted; counts must not be interpreted as
surface-area fractions.

Separately, it directly differentiates the implemented phase-flux components
Fᵢ = ½A²Dᵢ²pᵢ + Dᵢ|p|²A ∂A/∂pᵢ, D=(1,1,Γ), at Γ=0.5. It records
the smallest eigenvalue of the symmetric part of the resulting flux Jacobian.
This gives the sign of the principal quadratic form for the phase equation
(the positive 1/A² factor is omitted). The isotropic minimum is 0.125,
matching Γ²/2. This does not constitute a complete stability analysis of the
coupled phase/vapour system.

In the middle of the convexified horizontal sector, the existing construction
approximately satisfies A+Aθθ=0 and Aθ=0. For the actual phase flux at the
equator, its azimuthal Jacobian component is instead ½A²+A Aθθ+Aθ²,
approximately −½A². `test_horizontal_regularization_does_not_make_flux_elliptic`
checks this limiting case independently. Negative sampled values also occur
outside each polar cap: a modification confined to the cap cannot remove them.
This finding concerns the present implementation of the published equation;
it does not establish how the paper's unavailable supplement handled them.

For εxy=0.2 and εz=0.05, the sampled minimum was about -0.592 for sin²,
-27.22 for the cap s₀=0.0625 and -5.77 for s₀=0.25. Halving the
finite-difference interval from 1e-5 to 5e-6 preserved the first cap's minimum
and negative-sample count. Negative eigenvalues indicate that this sampled
angular energy is locally nonconvex in those directions, despite the separate
horizontal missing-orientation treatment. Sampled minima of the symmetric
implemented flux Jacobian were -1.14 (sin²), -27.67 (cap 0.0625), and
-6.23 (cap 0.25). Doubling the angular resolution retained these negative
values. The small finite-difference and directional grids cannot prove global
properties, and the diagnostic does not establish what method the paper used.
Parameters, sample counts and results are in
`results/polar-stiffness.json`.
