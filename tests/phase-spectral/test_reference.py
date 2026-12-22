import unittest
import numpy as np
from reference import Spectral, anis_and_gradient, phase_cpu
from fast import FastSpectral

class SpectralChecks(unittest.TestCase):
    def test_polar_cap_gradient_and_equivalence(self):
        rng = np.random.default_rng(42)
        p = [rng.normal(size=4096) for _ in range(3)]
        table = phase_cpu.boundaries(.2, .05)
        cap = .0625
        a, grad = anis_and_gradient(p, .2, .05, table, polar_cap=cap)
        raw, raw_grad = anis_and_gradient(p, .2, .05, table, polar_taper=False)
        s = (p[0]**2+p[1]**2)/sum(v*v for v in p)
        np.testing.assert_allclose(a[s >= cap], raw[s >= cap], atol=1e-14)
        for axis in range(3):
            np.testing.assert_allclose(grad[axis][s >= cap], raw_grad[axis][s >= cap], atol=1e-13)
            plus, minus = [v.copy() for v in p], [v.copy() for v in p]
            h = 1e-6
            plus[axis] += h
            minus[axis] -= h
            fd = (anis_and_gradient(plus,.2,.05,table,polar_cap=cap)[0] -
                  anis_and_gradient(minus,.2,.05,table,polar_cap=cap)[0])/(2*h)
            np.testing.assert_allclose(grad[axis], fd, atol=1e-5, rtol=3e-5)

    def test_polar_cap_has_unique_limit(self):
        radius = np.array([1e-2, 1e-3, 1e-4])
        p = [radius*np.cos(.17), radius*np.sin(.17), np.ones_like(radius)]
        a, grad = anis_and_gradient(p,.2,.05,phase_cpu.boundaries(.2,.05),polar_cap=.0625)
        self.assertLess(abs(a[-1]-1.05), 1e-8)
        self.assertLess(np.linalg.norm([v[-1] for v in grad]), 1e-3)

    def test_angular_gradient_against_finite_differences(self):
        # This checks the derivative of the evaluated energy independently of
        # the other implementation, including regularized orientation sectors.
        rng = np.random.default_rng(20261222)
        p = [rng.normal(size=4096) for _ in range(3)]
        table = phase_cpu.boundaries(.2, .05)
        _, gradient = anis_and_gradient(p, .2, .05, table)
        h = 1e-6
        for axis in range(3):
            plus = [component.copy() for component in p]
            minus = [component.copy() for component in p]
            plus[axis] += h
            minus[axis] -= h
            finite_difference = (anis_and_gradient(plus, .2, .05, table)[0] -
                                 anis_and_gradient(minus, .2, .05, table)[0]) / (2*h)
            np.testing.assert_allclose(gradient[axis], finite_difference,
                                       atol=5e-6, rtol=2e-5)

    def test_untapered_horizontal_anisotropy(self):
        # Independent closed form outside the convexification sector.
        rng = np.random.default_rng(20261222)
        p = [rng.normal(size=1024) for _ in range(3)]
        exy, ez = .01, .05
        table = phase_cpu.boundaries(exy, ez)
        a, grad = anis_and_gradient(p, exy, ez, table, polar_taper=False)
        x, y, z = p
        r2, p2 = x*x+y*y, x*x+y*y+z*z
        theta = np.arctan2(y, x)
        expected = 1+ez*(z*z-r2)/p2+exy*np.cos(6*theta)
        np.testing.assert_allclose(a, expected, atol=1e-14)
        h = 1e-6
        for axis in range(3):
            plus, minus = [v.copy() for v in p], [v.copy() for v in p]
            plus[axis] += h
            minus[axis] -= h
            def energy(v):
                xx, yy, zz = v
                return 1+ez*(zz*zz-xx*xx-yy*yy)/(xx*xx+yy*yy+zz*zz)+exy*np.cos(6*np.arctan2(yy, xx))
            np.testing.assert_allclose(grad[axis], (energy(plus)-energy(minus))/(2*h),
                                       atol=5e-6, rtol=2e-5)

    def test_untapered_convexified_gradient_and_fast_solver(self):
        rng = np.random.default_rng(23)
        p = [rng.normal(size=2048) for _ in range(3)]
        table = phase_cpu.boundaries(.2, .05)
        _, grad = anis_and_gradient(p, .2, .05, table, polar_taper=False)
        h = 1e-6
        for axis in range(3):
            plus, minus = [v.copy() for v in p], [v.copy() for v in p]
            plus[axis] += h
            minus[axis] -= h
            diff = (anis_and_gradient(plus, .2, .05, table, False)[0] -
                    anis_and_gradient(minus, .2, .05, table, False)[0])/(2*h)
            np.testing.assert_allclose(grad[axis], diff, atol=5e-6, rtol=2e-5)
        a = Spectral((8, 12, 16), .8, .5, .005, 1.6, .8, polar_taper=False)
        b = FastSpectral((8, 12, 16), .8, .5, .005, 1.6, .8, polar_taper=False)
        for _ in range(10): a.step(); b.step()
        np.testing.assert_allclose(a.f, b.f, atol=2e-12)
        np.testing.assert_allclose(a.u, b.u, atol=2e-12)

    def test_untapered_flux_is_singular_near_pole(self):
        # The limit depends on azimuth; this is a documented limitation,
        # not a convergence or correctness test for the published model.
        radius = np.array([1e-2, 1e-3, 1e-4])
        p = [radius*np.cos(.17), radius*np.sin(.17), np.ones_like(radius)]
        table = phase_cpu.boundaries(.2, .05)
        a, gradient = anis_and_gradient(p, .2, .05, table, polar_taper=False)
        flux = sum(v*v for v in p)*a*np.sqrt(sum(v*v for v in gradient))
        self.assertTrue(np.all(flux[1:] > 9*flux[:-1]))

    def test_horizontal_regularization_does_not_make_flux_elliptic(self):
        # At the center of the convexified horizontal sector, A_theta=0
        # and A+A_theta_theta=0. The Eq. 1 flux has an extra 1/2 on its
        # radial term, so its transverse derivative is approximately -A²/2.
        table = phase_cpu.boundaries(.2, .05)
        def flux(v):
            a, gradient = anis_and_gradient([np.array(x) for x in v], .2, .05, table)
            return .5*a*a*v + (v@v)*a*np.array(gradient), a
        p = np.array([1., 0., 0.]); tangent = np.array([0., 1., 0.]); h=1e-5
        plus, _ = flux(p+h*tangent); minus, _ = flux(p-h*tangent)
        _, a = flux(p)
        transverse = tangent@((plus-minus)/(2*h))
        self.assertAlmostEqual(transverse, -.5*a*a, delta=1e-6)

    def test_combined_angular_gradient_matches_scalar_reference(self):
        rng=np.random.default_rng(42)
        p=[rng.normal(size=(8, 8, 8)) for _ in range(3)]
        # Include exact polar and zero-gradient cases.
        for value in p: value[0,0,0]=0
        p[2][0,0,1]=1; p[0][0,0,1]=p[1][0,0,1]=0
        table=phase_cpu.boundaries(.2,.05)
        a,grad=anis_and_gradient(p,.2,.05,table)
        np.testing.assert_allclose(a,phase_cpu.anis(p,.2,.05,table),atol=2e-15)
        for axis in range(3):
            np.testing.assert_allclose(grad[axis],phase_cpu.anis_derivative(p,axis,.2,.05,table),atol=2e-14)

    def test_periodic_spectral_derivative(self):
        s=Spectral(16,.8,.5,.005,1.6,.8)
        x=np.arange(s.n)*s.dx
        k=2*np.pi/(s.n*s.dx)
        field=np.broadcast_to(np.cos(k*x)[None,None,:],(s.n,s.n,s.n))
        np.testing.assert_allclose(s.diff(field,s.k[0]),np.broadcast_to((-k*np.sin(k*x))[None,None,:],field.shape),atol=1e-12)

    def test_isotropic_phase_matches_analytic_rhs(self):
        # A smooth mode has an independently known continuum RHS; the
        # remaining discrepancy is the first-order time discretization.
        s = Spectral(16, .8, 1, 1e-5, 0, 0, exy=0, ez=0)
        x = np.arange(16)*s.dx
        k = 2*np.pi/(16*s.dx)
        mode = np.broadcast_to(np.cos(k*x)[None,None,:], s.shape)
        s.f = (.2 + .1*mode).copy()
        s.u.fill(0)
        initial = s.f.copy()
        rhs = -.05*k*k*mode + initial - initial**3
        s.step()
        np.testing.assert_allclose((s.f-initial)/s.dt, rhs, atol=2e-6)

    def test_linear_vapour_mode(self):
        s=Spectral(16,.8,.5,.005,1.6,.8)
        x=np.arange(s.n)*s.dx
        k=2*np.pi/(s.n*s.dx)
        mode=np.broadcast_to(np.cos(k*x)[None,None,:],(s.n,s.n,s.n))
        s.f.fill(-1);s.u=(.8+.1*mode).copy()
        s.step()
        expected=.8+.1*mode/(1+s.dt*3.7602*k*k)
        np.testing.assert_allclose(s.f,-1,atol=1e-12)
        np.testing.assert_allclose(s.u,expected,atol=1e-12)

    def test_nyquist_vapour_mode_is_damped(self):
        s=Spectral(16,.8,.5,.005,1.6,.8)
        mode=np.broadcast_to(((-1.)**np.arange(s.n))[None,None,:],s.shape)
        s.f.fill(-1);s.u=(.8+.1*mode).copy()
        s.step()
        k=np.pi/s.dx
        np.testing.assert_allclose(s.u,.8+.1*mode/(1+s.dt*3.7602*k*k),atol=1e-12)

    def test_nyquist_phase_mode_uses_second_derivative(self):
        s=Spectral((8, 12, 16),.8,1,.005,1,0,exy=0,ez=0)
        mode=np.broadcast_to(((-1.)**np.arange(16))[None,None,:],s.shape)
        s.f=(.1*mode).copy();s.u.fill(0)
        s.step()
        k=np.pi/s.dx
        expected=(.1+s.dt*(.1-.1**3))*mode/(1+s.dt*.5*k*k)
        np.testing.assert_allclose(s.f,expected,atol=1e-12)

    def test_optional_filter_removes_unresolved_vapour_mode(self):
        s=Spectral(18,.8,.5,.005,1.6,.8,spectral_filter=True)
        x=np.arange(s.n)
        low=np.cos(2*np.pi*x/s.n)
        high=np.cos(2*np.pi*6*x/s.n)  # exact one-third mode is excluded
        s.f.fill(-1);s.u=np.broadcast_to((.8+.1*low+.1*high)[None,None,:],s.shape).copy()
        s.step()
        k=2*np.pi/(s.n*s.dx)
        expected=.8+.1*low/(1+s.dt*3.7602*k*k)
        np.testing.assert_allclose(s.u,np.broadcast_to(expected[None,None,:],s.shape),atol=1e-12)

    def test_real_fft_matches_full_complex_solver(self):
        for filtered in (False, True):
            a=Spectral((8, 12, 16),.8,.5,.005,1.6,.8,spectral_filter=filtered)
            b=FastSpectral((8, 12, 16),.8,.5,.005,1.6,.8,spectral_filter=filtered)
            for _ in range(100): a.step(); b.step()
            np.testing.assert_allclose(a.f,b.f,atol=2e-12)
            np.testing.assert_allclose(a.u,b.u,atol=2e-12)

    def test_short_timestep_refinement(self):
        fields=[]
        for dt in (.01,.005,.0025):
            s=Spectral(16,.8,.5,dt,1.6,.8)
            for _ in range(round(.2/dt)): s.step()
            self.assertTrue(np.isfinite(s.f).all() and np.isfinite(s.u).all())
            fields.append((s.f.copy(),s.u.copy()))
        for component in (0,1):
            e1=np.sqrt(np.mean((fields[0][component]-fields[1][component])**2))
            e2=np.sqrt(np.mean((fields[1][component]-fields[2][component])**2))
            self.assertLess(e2,e1*.7)

if __name__=='__main__': unittest.main()
