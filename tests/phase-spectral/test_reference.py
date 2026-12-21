import unittest
import numpy as np
from reference import Spectral, anis_and_gradient, phase_cpu
from fast import FastSpectral

class SpectralChecks(unittest.TestCase):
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
