"""Float64 periodic finite-volume reference for the experimental GPU stencil."""
import argparse
import json
import time
import numpy as np

def boundaries(exy, ez):
    result = np.zeros(257)
    for i, c in enumerate(np.linspace(-1, 1, 257)):
        base = 1 + ez*c
        if 35*exy <= base:
            continue
        lo, hi = 1e-8, np.pi/6
        for _ in range(50):
            t = (lo+hi)/2
            residual = 6*exy*np.sin(6*t)*np.cos(t)/np.sin(t) - (base+exy*np.cos(6*t))
            if residual > 0: lo=t
            else: hi=t
        result[i] = (lo+hi)/2
    return result

def anis(p, exy, ez, table):
    x,y,z = p
    r2=x*x+y*y
    p2=r2+z*z
    safe=np.maximum(p2, 1e-30)
    c2=(z*z-r2)/safe
    theta=np.arctan2(y,x)
    folded=theta-np.round(theta/(np.pi/3))*(np.pi/3)
    tm=np.interp(np.clip((c2+1)*128,0,256),np.arange(257),table)
    base=1+ez*c2
    raw=base+exy*np.cos(6*theta)
    b=6*exy*np.sin(6*tm)/np.maximum(np.sin(tm),1e-30)
    replacement=base+exy*np.cos(6*tm)-b*np.cos(tm)+b*np.cos(folded)
    raw=np.where((tm>0)&(np.abs(folded)<tm),replacement,raw)
    raw=np.where(r2<=1e-12,base,raw)
    return np.where(p2<1e-12,1,base+r2/safe*(raw-base))

def anis_derivative(p, axis, exy, ez, table):
    x,y,z=p
    r2=x*x+y*y
    p2=r2+z*z
    safe=np.maximum(p2,1e-30)
    r_safe=np.maximum(r2,1e-30)
    c2=(z*z-r2)/safe
    theta=np.arctan2(y,x)
    folded=theta-np.round(theta/(np.pi/3))*(np.pi/3)
    tm=np.interp(np.clip((c2+1)*128,0,256),np.arange(257),table)
    sector=(tm>0)&(np.abs(folded)<tm)
    b=6*exy*np.sin(6*tm)/np.maximum(np.sin(tm),1e-30)
    raw_c=np.where(sector,ez*np.cos(folded)/np.cos(tm),ez)
    raw_theta=np.where(sector,-b*np.sin(folded),-6*exy*np.sin(6*theta))
    base=1+ez*c2
    raw=np.where(sector,base+exy*np.cos(6*tm)-b*np.cos(tm)+b*np.cos(folded),base+exy*np.cos(6*theta))
    raw=np.where(r2<=1e-12,base,raw)
    w=r2/safe
    dc=4*z*r2/(safe*safe) if axis==2 else -4*z*z*p[axis]/(safe*safe)
    dtheta=(-y/r_safe if axis==0 else x/r_safe if axis==1 else 0)
    d_c=ez+w*(raw_c-ez)-.5*(raw-base)
    value=d_c*dc+w*raw_theta*dtheta
    return np.where((p2<1e-12)|(r2<1e-12),0,value)

def step(f,u,dx,dt,gamma,lsat,exy,ez,table):
    # p components follow physical x,y,z, while arrays are indexed z,y,x.
    def shift(a,axis,offset):
        return np.roll(a,-offset,axis=2-axis)
    def face_grad(axis):
        out=[]
        for k in range(3):
            if k==axis:
                out.append((shift(f,axis,1)-f)/dx)
            else:
                d=(shift(f,k,1)-shift(f,k,-1))/(2*dx)
                out.append((d+shift(d,axis,1))/2)
        return out
    def flux(axis):
        p=face_grad(axis)
        p2=sum(v*v for v in p)
        a=anis(p,exy,ez,table)
        derivative=anis_derivative(p,axis,exy,ez,table)
        gi=p[axis]*(gamma if axis==2 else 1)
        return np.where(p2<1e-10,0,.5*a*a*gi+p2*a*derivative)
    grad=[(shift(f,k,1)-shift(f,k,-1))/(2*dx) for k in range(3)]
    p2=sum(v*v for v in grad)
    a=anis(grad,exy,ez,table)
    b=np.where(p2>1e-10,np.sqrt((grad[0]**2+grad[1]**2+gamma**2*grad[2]**2)/np.maximum(p2,1e-30)),1)
    div=np.zeros_like(f);du=np.zeros_like(u)
    for axis in range(3):
        fl=flux(axis)
        div+=(fl-shift(fl,axis,-1))*(gamma if axis==2 else 1)/dx
        qp=1-.5*(f+shift(f,axis,1))
        qm=1-.5*(f+shift(f,axis,-1))
        du+=(qp*(shift(u,axis,1)-u)-qm*(u-shift(u,axis,-1)))*(gamma**2 if axis==2 else 1)/dx**2
    fn=np.clip(f+dt*(div+f-f**3+3*b*(1-f*f)**2*u)/np.maximum(a*a,.05),-1,1)
    un=u+dt*1.8801*du-.5*lsat*b*(fn-f)
    return fn,un

def initial(n,dx,u0):
    z,y,x=np.indices((n,n,n),dtype=np.float64)
    c=(n-1)/2
    d=np.maximum(np.hypot(x-c,y-c)*dx-3*dx,np.abs(z-c)*dx-dx)
    return -np.tanh(d/np.sqrt(2)),np.full((n,n,n),u0)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--size',type=int,default=16)
    parser.add_argument('--time',type=float,default=.2)
    parser.add_argument('--dt',type=float,default=.002)
    parser.add_argument('--output')
    args=parser.parse_args()
    n=args.size; dx=.8; gamma=.5; u0=.8; lsat=1.6; exy=.2; ez=.05
    steps=round(args.time/args.dt)
    if abs(steps*args.dt-args.time)>1e-9: raise ValueError('Time must be a multiple of dt')
    table=boundaries(exy,ez)
    f,u=initial(n,dx,u0)
    start=time.monotonic()
    for _ in range(steps): f,u=step(f,u,dx,args.dt,gamma,lsat,exy,ez,table)
    print(json.dumps({'size':n,'dt':args.dt,'steps':steps,'time':steps*args.dt,'seconds':time.monotonic()-start,
                      'finite':bool(np.isfinite(f).all() and np.isfinite(u).all()),
                      'ice':int((f>0).sum()),'phiRange':[float(f.min()),float(f.max())],
                      'uRange':[float(u.min()),float(u.max())]}))
    if args.output:
        np.savez(args.output,phi=f,u=u)

if __name__=='__main__': main()
