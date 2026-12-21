# Experimental polar regularization

The optional `polarRegularization: 'sin2'` changes the reference anisotropy
away from the equatorial plane. Default `none` retains the reference angular
formula. For gradient p, define `c = (pz² - px² - py²)/|p|²`,
`w = (px² + py²)/|p|²`, and `Ab = 1 + ez*c`. The experimental function is
`A = Ab + w*(Araw - Ab)`, where `Araw` is the horizontally regularized
reference function. At the equator w is 1 and at the poles w is 0.

The shader differentiates this expression with the chain rule. In a horizontal
missing-orientation sector, the stationarity condition gives
`dAraw/dc = ez*cos(thetaFold)/cos(thetaM)`.
This assumes an exact solution of the reference stationarity equation.
The shader interpolates a table of 257 roots, so the derivative is approximate
near table intervals and sector transitions.

Run `node --test tests/polar-gradient.test.mjs tests/anisotropy.test.mjs` to
compare the chain-rule formula with centered differences of the angular
function over 5,997 gradient components. This CPU check uses the same root
table as the shader and independently evaluates the scalar function at
perturbed gradients. It does not execute WGSL.

Open `/tests/polar-regularization/` on a local HTTP server in a WebGPU browser
to check actual shader evolution. The check compares a planar field with and
without the taper, then compares both phase and vapour fields at matched times
with successively halved timesteps. These short runs establish local numerical
behavior for this grid and parameter set only.
