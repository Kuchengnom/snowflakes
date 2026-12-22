"""Run exploratory 3D spectral growth; snapshots are not validated models."""
import argparse
import json
from pathlib import Path
import time

import numpy as np
from reference import Spectral
from fast import FastSpectral


def measure(f, u, dx):
    ice = f > 0
    contacts = {
        'zMin': int(ice[0, :, :].sum()), 'zMax': int(ice[-1, :, :].sum()),
        'yMin': int(ice[:, 0, :].sum()), 'yMax': int(ice[:, -1, :].sum()),
        'xMin': int(ice[:, :, 0].sum()), 'xMax': int(ice[:, :, -1].sum()),
    }
    projection = ice.any(axis=0)
    ys, xs = np.nonzero(projection)
    ny, nx = projection.shape
    radii = []
    for angle in np.linspace(0, 2*np.pi, 360, endpoint=False):
        radius = 0.0
        for d in np.arange(0, min(nx, ny)/2, .25):
            x = round((nx-1)/2 + d*np.cos(angle))
            y = round((ny-1)/2 + d*np.sin(angle))
            if 0 <= x < nx and 0 <= y < ny and projection[y, x]:
                radius = d*dx
        radii.append(radius)
    return {
        'finite': bool(np.isfinite(f).all() and np.isfinite(u).all()),
        'phiRange': [float(f.min()), float(f.max())],
        'vapourRange': [float(u.min()), float(u.max())],
        'iceCells': int(ice.sum()), 'iceVolume': float(ice.sum()*dx**3),
        'contacts': contacts,
        'xyBounds': None if not len(xs) else [int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())],
        'radiusMin': min(radii), 'radiusMax': max(radii),
        'armPeaks': [max(radii[(a+j-30) % 360] for j in range(60)) for a in range(0,360,60)],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--nx', type=int, default=96)
    parser.add_argument('--ny', type=int, default=96)
    parser.add_argument('--nz', type=int, default=32)
    parser.add_argument('--dx', type=float, default=.8)
    parser.add_argument('--dt', type=float, default=.025)
    parser.add_argument('--gamma', type=float, default=.5)
    parser.add_argument('--u0', type=float, default=.8)
    parser.add_argument('--lsat', type=float, default=1.6)
    parser.add_argument('--exy', type=float, default=.2)
    parser.add_argument('--ez', type=float, default=.05)
    parser.add_argument('--seed-radius', type=float, default=8)
    parser.add_argument('--seed-half-height', type=float, default=1)
    parser.add_argument('--times', type=float, nargs='+', default=[5, 10, 25, 50])
    parser.add_argument('--filter', action='store_true', help='apply experimental 2/3 spectral truncation')
    parser.add_argument('--no-polar-taper', action='store_true', help='use untapered azimuth, singular at the poles')
    parser.add_argument('--polar-cap', type=float, help='experimental smooth cap width in sin²(angle), in (0, 1]')
    parser.add_argument('--fast', action='store_true', help='use the tested real-FFT implementation')
    parser.add_argument('--output-dir', type=Path, required=True)
    args = parser.parse_args()
    if args.dx <= 0 or args.dt <= 0 or not args.times or any(t <= 0 for t in args.times):
        parser.error('dx, dt and checkpoint times must be positive')
    if args.polar_cap is not None and (not 0 < args.polar_cap <= 1 or args.no_polar_taper):
        parser.error('polar-cap must be in (0, 1] and cannot be combined with --no-polar-taper')
    steps = [round(t/args.dt) for t in args.times]
    if any(abs(step*args.dt-t) > 1e-8 for step, t in zip(steps, args.times)) or steps != sorted(set(steps)):
        parser.error('checkpoint times must be increasing multiples of dt')
    args.output_dir.mkdir(parents=True, exist_ok=True)
    solver = FastSpectral if args.fast else Spectral
    sim = solver((args.nz,args.ny,args.nx),args.dx,args.gamma,args.dt,args.lsat,args.u0,
                   args.exy,args.ez,args.seed_radius,args.seed_half_height,args.filter,
                   polar_taper=not args.no_polar_taper, polar_cap=args.polar_cap)
    settings = vars(args).copy()
    settings['output_dir'] = str(settings['output_dir'])
    records = []
    start = time.monotonic()
    completed = 0
    for target in steps:
        while completed < target:
            sim.step()
            completed += 1
            if completed % 20 == 0 and not (np.isfinite(sim.f).all() and np.isfinite(sim.u).all()):
                print(json.dumps({'error':'non-finite field','step':completed}), flush=True)
                return 1
        stats = measure(sim.f, sim.u, args.dx)
        stats.update(step=completed, time=completed*args.dt, seconds=time.monotonic()-start)
        records.append(stats)
        np.savez_compressed(args.output_dir / f'step-{completed}.npz', phi=sim.f, u=sim.u)
        (args.output_dir / 'metrics.json').write_text(json.dumps({'settings':settings,'records':records},indent=2)+'\n')
        print(json.dumps(stats), flush=True)
        if not stats['finite'] or any(stats['contacts'].values()):
            break
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
