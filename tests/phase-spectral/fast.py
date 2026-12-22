"""Real-FFT implementation of the experimental CPU spectral split."""
import numpy as np
from scipy.fft import fftfreq, irfftn, rfftfreq, rfftn

from reference import Spectral, anis_and_gradient


class FastSpectral(Spectral):
    """Use real transforms and accumulate divergences in frequency space."""

    def __init__(self, *args, workers=1, **kwargs):
        super().__init__(*args, **kwargs)
        self.workers = workers
        nz, ny, nx = self.shape
        kz, ky = (2*np.pi*fftfreq(n, self.dx) for n in (nz, ny))
        kx = 2*np.pi*rfftfreq(nx, self.dx)
        self.k2 = kx[None, None, :]**2 + ky[None, :, None]**2 + self.gamma**2*kz[:, None, None]**2
        mz = 3*np.abs(np.rint(fftfreq(nz)*nz)) < nz
        my = 3*np.abs(np.rint(fftfreq(ny)*ny)) < ny
        mx = 3*np.abs(np.rint(rfftfreq(nx)*nx)) < nx
        self.mask = mz[:, None, None] & my[None, :, None] & mx[None, None, :]
        kz[nz//2] = ky[ny//2] = kx[nx//2] = 0
        self.k = [kx[None, None, :], ky[None, :, None], kz[:, None, None]]

    def fft(self, field):
        return rfftn(field, workers=self.workers)

    def inv(self, field):
        return irfftn(field, s=self.shape, workers=self.workers)

    def step(self):
        f, u = self.f, self.u
        gamma, dt, k = self.gamma, self.dt, self.k
        fh, uh = self.fft(f), self.fft(u)
        if self.spectral_filter:
            fh, uh = fh*self.mask, uh*self.mask
            f, u = self.inv(fh), self.inv(uh)
        p = [self.inv(1j*wave*fh) for wave in k]
        p2 = sum(component*component for component in p)
        a, derivatives = anis_and_gradient(p, self.exy, self.ez, self.table, self.polar_taper, self.polar_cap)
        b = np.where(p2 > 1e-10,
                     np.sqrt((p[0]**2+p[1]**2+gamma**2*p[2]**2)/np.maximum(p2, 1e-30)), 1)

        phase_div_hat = -.5*self.k2*fh
        vapour_residual_hat = np.zeros_like(uh)
        for axis in range(3):
            factor = gamma if axis == 2 else 1
            flux = .5*(a*a-1)*p[axis]*factor + p2*a*derivatives[axis]
            phase_div_hat += factor*1j*k[axis]*self.fft(flux)
            gradient_u = self.inv(1j*k[axis]*uh)*factor
            vapour_residual_hat += factor*1j*k[axis]*self.fft((-1-f)*gradient_u)

        phase_div = self.inv(phase_div_hat)
        rhs = (phase_div+f-f**3+3*b*(1-f*f)**2*u)/np.maximum(a*a, .05)
        next_fh = (fh+dt*(self.fft(rhs)+.5*self.k2*fh))/(1+dt*.5*self.k2)
        if self.spectral_filter:
            next_fh *= self.mask
        next_f = self.inv(next_fh)
        next_uh = (uh+dt*1.8801*vapour_residual_hat-
                   .5*self.lsat*self.fft(b*(next_f-f)))/(1+dt*3.7602*self.k2)
        if self.spectral_filter:
            next_uh *= self.mask
        self.f, self.u = next_f, self.inv(next_uh)
