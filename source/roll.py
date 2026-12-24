"""Tumblelight motion source. Python 3.9+ standard library, no DCC dependency.

Run 'python3 source/roll.py 11 output.json' to reproduce November's motion.
Use 'python3 source/roll.py 08 peridot.json --guide 11' for August's mesh
with November's path. Positions are in model units, quaternions in WXYZ order.
The seven values in each guide knot are time (1/24 s), X, Y, the two tangent
components, twist (degrees), and angular tangent (degrees per time unit).
"""
import argparse
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FPS = 48
GROUND = -1.075

def ease(t):
    x = min(1., max(0., t))
    return x*x*x*(10+x*(-15+6*x))

def curve(t, keys):
    a,b = next(((a,b) for a,b in zip(keys,keys[1:]) if t <= b[0]+1e-8), keys[-2:])
    h = b[0]-a[0]
    f = (t-a[0])/h
    def coord(k,r):
        return ((1+2*f)*(1-f)**2*a[k]+f*(1-f)**2*h*a[r]
                +f*f*(3-2*f)*b[k]+f*f*(f-1)*h*b[r])
    return coord(1,3),coord(2,4),math.radians(coord(5,6))

def multiply(a,b):
    w,x,y,z=a
    i,j,k,l=b
    q=(w*i-x*j-y*k-z*l, w*j+x*i+y*l-z*k, w*k-x*l+y*i+z*j, w*l+x*k-y*j+z*i)
    length=math.hypot(*q)
    return tuple(u/length for u in q)

def around_y(t):
    return (math.cos(t/2),0.,math.sin(t/2),0.)

def rotation(q):
    w,x,y,z=q
    return ((1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)),
            (2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)),
            (2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)))

def dot(a,b):
    return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

def support(q,vertices):
    rows=rotation(q)
    p=min(vertices,key=lambda v:dot(rows[2],v))
    return tuple(dot(r,p) for r in rows)

def azimuth(k):
    t=math.tau*k/480
    return t-.40*math.sin(t)-.075*math.sin(2*t)

def solve(vertices,keys):
    rest=int(keys[-1][0]*2)
    assert keys[0][0] == 0 and 0 < rest <= 124
    poses={}
    def save(i,x,y,z,q,phase,lift):
        poses[i]=[round(v,9) for v in (x,y,z,*q,phase,lift)]
    # Integrate the no-slip rolling constraint backwards, so the last facet
    # meets the spin exactly. Re-evaluate the support vertex at each microstep.
    initial=-.5*azimuth(2)*(84-62)
    phase=initial
    q=around_y(initial)
    for i in range(rest,-1,-1):
        x,y,_=curve(i/2,keys)
        save(i,x,y,GROUND-support(q,vertices)[2],q,phase,0.)
        if not i:break
        for j in range(14):
            a=curve(i/2-j/28,keys)
            b=curve(i/2-(j+1)/28,keys)
            dx,dy,spin=(e-s for s,e in zip(a,b))
            rx,ry,rz=support(q,vertices)
            omega=((dy+spin*rx)/(-rz),-(dx-spin*ry)/(-rz),spin)
            speed=math.hypot(*omega)
            if speed<1e-11:continue
            phase+=dot(omega,tuple(row[1] for row in rotation(q)))
            u=math.sin(.5*speed)/speed
            q=multiply((math.cos(.5*speed),*(v*u for v in omega)),q)
    for i in range(rest+1,168):
        t=i/2
        phase=initial*(1-(max(0,(t-62)/22))**2)
        q=around_y(phase)
        lift=ease((t-61)/17)
        overshoot=lift*(1-ease((t-77)/7))
        y=keys[-1][2]*(1-lift)+.013*overshoot
        z=(GROUND-support(q,vertices)[2])*(1-lift)+.018*overshoot
        save(i,0.,y,z,q,phase,lift)
    for i in range(481):
        a=azimuth(i)
        save(168+i,0.,0.,0.,around_y(a),a,1.)
    rows=[poses[i] for i in range(649)]
    return dict(fps=FPS,first=1,last=648,loop_start=169,columns='x y z qw qx qy qz phase_rad lift'.split(),samples=rows)

def month_id(value):
    """Accept both 8 and 08, and keep filenames and guide keys consistent."""
    text = str(value)
    if not (text.isascii() and text.isdigit() and 1 <= len(text) <= 2 and 1 <= int(text) <= 12):
        raise ValueError("Month must be between 01 and 12.")
    return text.zfill(2)


def build(month, guide=None):
    """Solve the selected path against the target stone's actual contact points."""
    month = month_id(month)
    route = month if guide is None else month_id(guide)
    obj, = (ROOT / "mesh").glob(month + "-*.obj")
    vertices = [tuple(map(float, line.split()[1:4]))
                for line in obj.read_text(encoding="utf-8").splitlines()
                if line.startswith("v ")]
    guides = json.loads((ROOT / "source/guides.json").read_text(encoding="utf-8"))
    return solve(vertices, guides[route]["keys"])


def main():
    parser = argparse.ArgumentParser(
        description="按宝石切面重新计算滚入与自转，输出动作 JSON。",
        epilog="示例  python3 source/roll.py 08 peridot.json --guide 11",
        allow_abbrev=False,
    )
    parser.add_argument("month", type=month_id, metavar="MONTH",
                        help="宝石月份（01–12），决定使用哪个网格")
    parser.add_argument("output", type=Path, metavar="OUTPUT", help="输出的 JSON 路径")
    parser.add_argument("--guide", type=month_id, metavar="MONTH",
                        help="借用哪个月的出场路线（01–12），省略时使用宝石原路线")
    args = parser.parse_args()
    clip = build(args.month, args.guide)
    args.output.write_text(json.dumps(clip, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
