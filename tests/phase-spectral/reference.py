"""Experimental periodic pseudo-spectral split, not the published solver."""
import importlib.util
from pathlib import Path

import numpy as np
from scipy.fft import fftfreq, fftn, ifftn

# Reuse the independently checked angular function; the spatial discretization
# and timestep below are separate from the finite-volume CPU reference.
path = Path(__file__).resolve().parents[1] / 'phase-cpu' / 'reference.py'
spec = importlib.util.spec_from_file_location('phase_cpu_reference', path)
phase_cpu = importlib.util.module_from_spec(spec)
spec.loader.exec_module(phase_cpu)
anis = phase_cpu.anis
anis_derivative = phase_cpu.anis_derivative


def anis_and_gradient(p, exy, ez, table, polar_taper=True, polar_cap=None):
    """Evaluate the selected angular function and its gradient together."""
    x, y, z = p
    r2 = x*x + y*y
    p2 = r2 + z*z
    safe = np.maximum(p2, 1e-30)
    c2 = (z*z - r2) / safe
    theta = np.arctan2(y, x)
    folded = theta - np.round(theta / (np.pi / 3)) * (np.pi / 3)
    tm = np.interp(np.clip((c2+1)*128, 0, 256), np.arange(257), table)
    sector = (tm > 0) & (np.abs(folded) < tm)
    b = 6*exy*np.sin(6*tm) / np.maximum(np.sin(tm), 1e-30)
    base = 1 + ez*c2
    raw = np.where(sector,
        base + exy*np.cos(6*tm) - b*np.cos(tm) + b*np.cos(folded),
        base + exy*np.cos(6*theta))
    raw = np.where(r2 <= 1e-12, base, raw)
    w = r2 / safe
    if polar_cap is not None:
        t = np.clip(w / polar_cap, 0, 1)
        w = t*t*(3-2*t)
        dw_dc = -3*t*(1-t)/polar_cap
    elif not polar_taper:
        # Horizontal azimuth is undefined at the pole. The exact axis is
        # assigned the base value, while nearby directional limits differ.
        w = np.where(r2 > 1e-12, 1., 0.)
    a = np.where(p2 < 1e-12, 1, base + w*(raw-base))
    raw_c = np.where(sector, ez*np.cos(folded)/np.cos(tm), ez)
    raw_theta = np.where(sector, -b*np.sin(folded), -6*exy*np.sin(6*theta))
    if polar_cap is not None:
        d_c = ez + w*(raw_c-ez) + dw_dc*(raw-base)
    else:
        d_c = ez + w*(raw_c-ez) - (.5*(raw-base) if polar_taper else 0)
    dc = [-4*z*z*x/(safe*safe), -4*z*z*y/(safe*safe), 4*z*r2/(safe*safe)]
    angular_scale = w/np.maximum(r2, 1e-30) if polar_cap is not None else (1/safe if polar_taper else 1/np.maximum(r2, 1e-30))
    angular = [-y*raw_theta*angular_scale, x*raw_theta*angular_scale, np.zeros_like(z)]
    valid = (p2 >= 1e-12) & (r2 >= 1e-12)
    gradient = [np.where(valid, d_c*dc[i] + angular[i], 0) for i in range(3)]
    return a, gradient


class Spectral:
    def __init__(self, n, dx, gamma, dt, lsat, u0, exy=.2, ez=.05,
                 seed_radius=3, seed_half_height=1, spectral_filter=False, polar_taper=True, polar_cap=None):
        # Shapes are given in NumPy axis order (z, y, x), in cells.
        shape = (n, n, n) if isinstance(n, int) else tuple(n)
        if len(shape) != 3 or any(size < 4 or size % 2 for size in shape):
            raise ValueError('each grid dimension must be an even integer >= 4')
        self.shape = shape
        self.spectral_filter = spectral_filter
        self.polar_taper = polar_taper
        if polar_cap is not None and not 0 < polar_cap <= 1:
            raise ValueError('polar_cap must be in (0, 1]')
        self.polar_cap = polar_cap
        self.n = n if isinstance(n, int) else None
        self.dx, self.gamma, self.dt = dx, gamma, dt
        self.lsat, self.exy, self.ez = lsat, exy, ez
        self.table = phase_cpu.boundaries(exy, ez)

        # Real-valued first derivatives set the even-grid Nyquist mode to zero.
        # This is an experimental choice, not a reconstruction of the paper.
        frequencies = [2 * np.pi * fftfreq(size, dx) for size in shape]
        kz, ky, kx = frequencies
        # A second derivative retains the Nyquist wave number. For a real
        # first derivative, the unpaired Nyquist coefficient must be zero.
        self.k2 = kx[None, None, :]**2 + ky[None, :, None]**2 + gamma**2*kz[:, None, None]**2
        # Optional 2/3 truncation mitigates quadratic aliasing. It does not
        # exactly de-alias the higher-order and non-polynomial nonlinearities.
        mz, my, mx = [3 * np.abs(np.rint(fftfreq(size) * size)) < size for size in shape]
        self.mask = mx[None, None, :] & my[None, :, None] & mz[:, None, None]
        dz, dy, dx_k = [wave.copy() for wave in frequencies]
        for wave in (dz, dy, dx_k):
            wave[len(wave) // 2] = 0
        self.k = [dx_k[None, None, :], dy[None, :, None], dz[:, None, None]]
        z, y, x = np.indices(shape, dtype=np.float64)
        cz, cy, cx = ((size - 1) / 2 for size in shape)
        distance = np.maximum(
            np.hypot(x - cx, y - cy) * dx - seed_radius * dx,
            np.abs(z - cz) * dx - seed_half_height * dx,
        )
        self.f = -np.tanh(distance / np.sqrt(2))
        self.u = np.full(shape, u0, dtype=np.float64)

    def diff(self, field, wave_number):
        return ifftn(1j * wave_number * fftn(field)).real

    def step(self):
        f, u = self.f, self.u
        gamma, dt, k = self.gamma, self.dt, self.k
        fh, uh = fftn(f), fftn(u)
        if self.spectral_filter:
            fh, uh = fh * self.mask, uh * self.mask
            f, u = ifftn(fh).real, ifftn(uh).real
        p = [ifftn(1j * wave * fh).real for wave in k]
        p2 = sum(component * component for component in p)
        a, derivatives = anis_and_gradient(p, self.exy, self.ez, self.table, self.polar_taper, self.polar_cap)
        b = np.where(
            p2 > 1e-10,
            np.sqrt((p[0]**2 + p[1]**2 + gamma**2 * p[2]**2) / np.maximum(p2, 1e-30)),
            1,
        )

        lap_f = ifftn(-self.k2 * fh).real
        lap_u = ifftn(-self.k2 * uh).real
        # Isolate the constant Laplacians before taking first derivatives.
        # Otherwise a Nyquist checkerboard would have a zero gradient and
        # escape both phase smoothing and vapor diffusion.
        phase_div = .5 * lap_f
        vapour_div = 2 * lap_u
        for axis in range(3):
            factor = gamma if axis == 2 else 1
            derivative = derivatives[axis]
            flux = .5 * (a*a - 1) * p[axis] * factor + p2 * a * derivative
            phase_div += factor * self.diff(flux, k[axis])
            vapour_gradient = ifftn(1j * k[axis] * uh).real * factor
            vapour_div += factor * self.diff((-1 - f) * vapour_gradient, k[axis])

        # Constant-Laplacian implicit split; all remaining terms are explicit.
        rhs = (phase_div + f - f**3 + 3*b*(1-f*f)**2*u) / np.maximum(a*a, .05)
        next_fh = (fh + dt*fftn(rhs - .5*lap_f)) / (1 + dt*.5*self.k2)
        if self.spectral_filter:
            next_fh *= self.mask
        new_f = ifftn(next_fh).real
        rhs_u = 1.8801*vapour_div - 3.7602*lap_u - .5*self.lsat*b*(new_f-f)/dt
        next_uh = (uh + dt*fftn(rhs_u)) / (1 + dt*3.7602*self.k2)
        if self.spectral_filter:
            next_uh *= self.mask
        new_u = ifftn(next_uh).real
        self.f, self.u = new_f, new_u
