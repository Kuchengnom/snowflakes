"""Measure sensitivity to float32 seed rounding in the CPU spectral solver."""
import json
from pathlib import Path

import numpy as np
from fast import FastSpectral


def main():
    records = []
    for mode in ('sin2', 'none', 'cap'):
        for dt in (.0005, .00025, .000125):
            options = dict(seed_radius=4, polar_taper=mode != 'none',
                           polar_cap=.0625 if mode == 'cap' else None)
            exact = FastSpectral((8, 16, 16), .8, .5, dt, 1.6, .8, **options)
            rounded = FastSpectral((8, 16, 16), .8, .5, dt, 1.6, .8, **options)
            rounded.f = rounded.f.astype(np.float32).astype(np.float64)
            rounded.u = rounded.u.astype(np.float32).astype(np.float64)
            initial_max = float(np.max(np.abs(exact.f - rounded.f)))
            for _ in range(round(.025 / dt)):
                exact.step()
                rounded.step()
            delta = exact.f - rounded.f
            records.append(dict(polar_mode=mode, polar_cap=.0625 if mode == 'cap' else None,
                                dt=dt, time=.025,
                                initial_phi_max=initial_max,
                                phi_rms=float(np.sqrt(np.mean(delta**2))),
                                phi_max=float(np.max(np.abs(delta))),
                                finite=bool(np.isfinite(exact.f).all() and
                                            np.isfinite(rounded.f).all())))
    output = Path(__file__).parent / 'results' / 'polar-seed-precision.json'
    output.write_text(json.dumps(records, indent=2) + '\n')
    print(output)


if __name__ == '__main__':
    main()
