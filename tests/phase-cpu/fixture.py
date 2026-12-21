"""Generate an independent float64 reference from float32 seed fields."""
import argparse
import json
from pathlib import Path
import numpy as np
from reference import initial, step, boundaries

n=12
dx=.8
dt=.002
f,u=initial(n,dx,.8)
f=f.astype(np.float32).astype(np.float64)
u=u.astype(np.float32).astype(np.float64)
table=boundaries(.2,.05)
snapshots=[dict(steps=0,phi=f.ravel().tolist(),u=u.ravel().tolist())]
for i in range(1,101):
    f,u=step(f,u,dx,dt,.5,1.6,.2,.05,table)
    if i in (1,100):
        snapshots.append(dict(steps=i,phi=f.ravel().tolist(),u=u.ravel().tolist()))
fixture_path=Path(__file__).with_name('fixture.json')
content=json.dumps(dict(size=n,dt=dt,snapshots=snapshots),separators=(',',':'))+'\n'
parser=argparse.ArgumentParser()
parser.add_argument('--check', action='store_true', help='fail if the stored fixture differs')
args=parser.parse_args()
if args.check:
    if fixture_path.read_text() != content:
        raise SystemExit('CPU fixture is stale; regenerate it with fixture.py')
    print('CPU fixture matches the reference implementation')
else:
    fixture_path.write_text(content)
