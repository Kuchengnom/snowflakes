"""Regenerate the float64 CPU reference fixture with NumPy and SciPy."""
import argparse
import importlib.util
import json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
path = HERE.parent / 'phase-spectral' / 'reference.py'
spec = importlib.util.spec_from_file_location('spectral_reference', path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def values(a):
    return [float(x) for x in a.ravel()]

cases = []
for shape in ((4, 8, 8), (4, 8, 16)):
    for filtered, polar in ((False, 'sin2'), (True, 'sin2'), (False, 'none'), (True, 'none'), (False, 'cap'), (True, 'cap')):
        s = module.Spectral(shape, .8, .5, .0005, 1.6, .8,
                            seed_radius=1.5, seed_half_height=.5, spectral_filter=filtered,
                            polar_taper=polar == 'sin2', polar_cap=.0625 if polar == 'cap' else None)
        if polar == 'none':
            # A symmetric seed has many exactly axial gradients. Its
            # singular azimuth is ill-conditioned under float32 FFT noise.
            # This fixture instead checks the formula away from that case.
            s.f += np.random.default_rng(42).normal(0, .01, shape)
        # GPU receives f32 inputs, then the reference evolves in float64.
        s.f = s.f.astype(np.float32).astype(np.float64)
        s.u = s.u.astype(np.float32).astype(np.float64)
        case = {'dimensions': list(reversed(shape)), 'spectralFilter': filtered, 'polarRegularization': polar,
                'initial': [values(s.f), values(s.u)], 'checkpoints': {}}
        for t in range(1, 101):
            s.step()
            if t in (1, 100):
                case['checkpoints'][str(t)] = [values(s.f), values(s.u)]
        cases.append(case)
content = json.dumps(cases, separators=(',', ':')) + '\n'
parser = argparse.ArgumentParser()
parser.add_argument('--check', action='store_true', help='fail if the stored fixture differs')
args = parser.parse_args()
fixture = HERE / 'fixture.json'
if args.check:
    if fixture.read_text() != content:
        raise SystemExit('Spectral fixture is stale; regenerate it with fixture.py')
    print('Spectral fixture matches the CPU reference')
else:
    fixture.write_text(content)
