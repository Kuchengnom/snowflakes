"""Sample tangent stiffness of the implemented angular energy, not a proof of convexity."""
import argparse
import json
from pathlib import Path

import numpy as np
from reference import anis_and_gradient, phase_cpu


def scan(mode, cap=None, n_polar=91, n_azimuth=61, step=1e-5, exy=.2, ez=.05):
    # Reflection/rotation symmetry permits one polar quadrant and one sector.
    psi, theta = np.meshgrid(np.linspace(.001, np.pi/2, n_polar),
                             np.linspace(.001, np.pi/6-.001, n_azimuth), indexing='ij')
    p = [np.sin(psi)*np.cos(theta), np.sin(psi)*np.sin(theta), np.cos(psi)]
    table = phase_cpu.boundaries(exy, ez)
    opts = {'polar_taper': mode == 'sin2', 'polar_cap': cap}
    def flux(v):
        a, grad = anis_and_gradient(v, exy, ez, table, **opts)
        q = sum(x*x for x in v)
        return [a*a*x + q*a*g for x, g in zip(v, grad)]
    hessian = np.empty(psi.shape+(3,3))
    principal = np.empty_like(hessian)
    scale = (1, 1, .5)
    def solver_flux(v):
        a, grad = anis_and_gradient(v, exy, ez, table, **opts)
        q = sum(x*x for x in v)
        return [.5*a*a*scale[i]**2*v[i]+scale[i]*q*a*grad[i] for i in range(3)]
    for i in range(3):
        plus, minus = [x.copy() for x in p], [x.copy() for x in p]
        plus[i] += step; minus[i] -= step
        fp, fm = flux(plus), flux(minus)
        sp, sm = solver_flux(plus), solver_flux(minus)
        for j in range(3):
            hessian[...,j,i] = (fp[j]-fm[j])/(2*step)
            principal[...,j,i] = (sp[j]-sm[j])/(2*step)
    hessian = (hessian + np.swapaxes(hessian,-1,-2))*.5
    meridian = np.stack([np.cos(psi)*np.cos(theta),np.cos(psi)*np.sin(theta),-np.sin(psi)],axis=-1)
    azimuth = np.stack([-np.sin(theta),np.cos(theta),np.zeros_like(theta)],axis=-1)
    tangent = np.stack([meridian,azimuth],axis=-1)
    matrix = np.einsum('...ia,...ij,...jb->...ab',tangent,hessian,tangent)
    smallest = np.linalg.eigvalsh(matrix)[...,0]
    at = np.unravel_index(np.argmin(smallest),smallest.shape)
    principal = (principal + np.swapaxes(principal,-1,-2))*.5
    principal_min = np.linalg.eigvalsh(principal)[...,0]
    pos = np.unravel_index(np.argmin(principal_min),principal_min.shape)
    return {'mode':mode,'polarCap':cap,'polarSamples':n_polar,'azimuthSamples':n_azimuth,
        'differenceStep':step,'minTangentEigenvalue':float(smallest[at]),
        'atPolarDegrees':float(np.degrees(psi[at])),'atAzimuthDegrees':float(np.degrees(theta[at])),
        'negativeCount':int((smallest < -1e-4).sum()),'totalSamples':int(smallest.size),
        'gamma':.5,'minFluxJacobianEigenvalue':float(principal_min[pos]),
        'fluxMinAtPolarDegrees':float(np.degrees(psi[pos])),
        'fluxMinAtAzimuthDegrees':float(np.degrees(theta[pos])),
        'negativeFluxJacobianCount':int((principal_min < -1e-4).sum()),
        'negativeFluxInsideCap':None if cap is None else int(((principal_min < -1e-4)&(np.sin(psi)**2<cap)).sum()),
        'negativeFluxOutsideCap':None if cap is None else int(((principal_min < -1e-4)&(np.sin(psi)**2>=cap)).sum()),
        'negativeInsideCap':None if cap is None else int(((smallest < -1e-4)&(np.sin(psi)**2<cap)).sum()),
        'negativeOutsideCap':None if cap is None else int(((smallest < -1e-4)&(np.sin(psi)**2>=cap)).sum())}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    isotropic=scan('sin2',n_polar=9,n_azimuth=7,exy=0,ez=0)
    if abs(isotropic['minTangentEigenvalue']-1)>1e-8:
        raise RuntimeError('Isotropic stiffness check failed')
    if abs(isotropic['minFluxJacobianEigenvalue']-.125)>1e-8:
        raise RuntimeError('Isotropic flux Jacobian check failed')
    result={'parameters':{'exy':.2,'ez':.05},'isotropicCheck':isotropic,
            'results':[scan('sin2'),scan('cap',.0625),scan('cap',.25),
                       scan('cap',.0625,step=5e-6),
                       scan('sin2',n_polar=181,n_azimuth=121,step=5e-6),
                       scan('cap',.0625,n_polar=181,n_azimuth=121,step=5e-6),
                       scan('cap',.25,n_polar=181,n_azimuth=121,step=5e-6)]}
    args.output.write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))

if __name__=='__main__': main()
