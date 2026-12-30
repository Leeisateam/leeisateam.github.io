"""Proof certificates and independent checks for Exactly Two Points in a Random Unit Disk.

Use --angular-only for the new bound. Use --rows-only for the row proofs.
Run with Python 3.10+, NumPy and SciPy.  The rational comparisons are exact.
The periodic examples and numerical quadratures are sanity checks only.
Run without -O since the certificates use assertions. The unrestricted problem still has a gap.
The two-translate certificate can take several minutes. All calculations
on which the box exclusions depend are integer or rational calculations.
"""
from fractions import Fraction as Q
from itertools import combinations, product
from functools import lru_cache
from math import cos, pi, sqrt, isqrt
import numpy as np
from scipy.integrate import quad
from scipy.spatial import cKDTree

def enclosure(q):
    """Enclose the square root by rationals, without a floating-point step."""
    d = 10**14
    k = isqrt(int(q*d*d))
    return Q(k,d), Q(k+1,d)

def angular_certificates():
    # Lengths and angles use units 1/S, integral values use 1/(B*S).
    S = 10**24
    B = 10**6
    unit = B*S
    def ceildiv(a,b):
        return -(-a//b)
    def root(u,v):
        x=isqrt(S*S*u//v)
        return x,x+1
    low = root(928,995)
    top = root(1037,970)
    switch = root(7801,7204)  # (1-b/4)/(1-b) for b=.0995
    center = root(995*2935-970*67,995*2935)
    one = (S,S)
    c,g,m,b,w=map(Q,['.970','.037','.995','.0995','.658'])
    assert low==root(m-(1-c+g),m)
    assert top==root(1+g,c)
    assert switch==root(1-b/4,1-b)
    assert center==root(m*(m+2*c)-c*(1-c+g),m*(m+2*c))
    assert w*49>=b*324 and (c-w+b)*Q('.3')**2>g
    for t in [Q('.5'),Q('.9')]:
        assert (1-w+b)*(2*t-1)**2-(c-w+b)*t*t < -g
    assert (1-b-c)*Q('.9')**2 < -g
    assert 4-c-4/(1+Q(low[0],S))>m
    assert Q('.965')*S<low[0]<low[1]<S<top[0]<top[1]<104*S//100
    assert Q('1.04')*S<switch[0]<switch[1]<Q('1.05')*S
    assert Q('1.3')>2*Q('1.04')/Q('1.73') and Q('1.73')**2<3
    assert (b+c-1)*Q('.25')-(g+b/4)*(1/Q('1.05')-1/Q('1.3'))>Q('.006')
    assert Q('.00405')*Q('1.02')<Q('.006') and Q('1.02')**2>Q('1.04')
    # Closed integer intervals. For 0 <= x <= .42 use the consecutive
    # odd and even partial sums of atan, with 16 and 17 terms.
    def atan4(lo,hi):
        assert 0<=lo<=hi and 100*hi<=42*S
        u=lo*lo//S
        v=ceildiv(hi*hi,S)
        p,q=lo,hi
        L=H=0
        for j in range(17):
            k=2*j+1
            if j%2:
                L-=ceildiv(q,k)
                H-=p//k
            else:
                if j<16: L+=p//k
                H+=ceildiv(q,k)
            p,q=p*u//S,ceildiv(q*v,S)
        return 4*L,4*H
    # pi = 16 atan(1/5)-4 atan(1/239), from the tangent addition rule.
    a,A=atan4(S//5,S//5)
    d,D=atan4(S//239,ceildiv(S,239))
    pilo,pihi=4*a-D,4*A-d
    assert 314159*S<100000*pilo and 100000*pihi<314160*S
    margin=g*Q(pilo,S)/2-2*Q('.02835')-Q('.00071')
    assert margin>Q('.000709')
    assert Q(7,11)*(Q('.969')-Q(120,49)*Q('.031'))>Q('.568')
    assert c-margin*Q('.568')<Q('.9696')

    @lru_cache(None)
    def sine(i,n):
        assert 0<=i<=n
        lo=pilo*i//(2*n)
        hi=ceildiv(pihi*i,2*n)
        u=lo*lo//S
        v=ceildiv(hi*hi,S)
        p,q=lo,hi
        L=H=0
        for j in range(15):
            if j%2:
                L-=q; H-=p
            else:
                if j<14: L+=p
                H+=q
            div=S*(2*j+2)*(2*j+3)
            p,q=p*u//div,ceildiv(q*v,div)
        return max(0,L),min(S,H)

    @lru_cache(100000)
    def primitive(h,x):
        # P = h sqrt((x^2-h^2)_+) and A = acos(min(1,h/x)).
        # 4 atan(sqrt(x^2-h^2)/(x+h+sqrt(2x(x+h)))) = A.
        l,u=h; r,t=x
        assert 0<=l<=u and 0<r<=t
        if l>=t:return (0,0,0,0)
        a=isqrt(max(0,r*r-u*u))
        d=isqrt(t*t-l*l)+1
        v0=a*S//(t+u+isqrt(2*t*(t+u))+1)
        v1=ceildiv(d*S,r+l+isqrt(2*r*(r+l)))
        ang0,ang1=atan4(v0,v1)
        return l*a//S,ceildiv(u*d,S),ang0,ang1

    def segment(h,r,t,p,q):
        # Integrate p/B times the squared radius plus q/B.
        a,b,u,v=primitive(h,r)
        d,e,w,z=primitive(h,t)
        return (min(p*(d-b),p*(e-a))+min(q*(w-v),q*(z-u)),
                max(p*(d-b),p*(e-a))+max(q*(w-v),q*(z-u)))
    def add(x,y):
        return x[0]+y[0],x[1]+y[1]
    def larger(a,b):
        return max(a[0],b[0]),max(a[1],b[1])
    def smaller(a,b):
        return min(a[0],b[0]),min(a[1],b[1])
    @lru_cache(50000)
    def full(h):
        return add(segment(h,low,one,995000,-928000),
                   segment(h,one,top,-970000,1037000))
    def tail(h,r):
        if r<=low[0]:return full(h)
        if r>=top[1]:return 0,0
        q=(r,r)
        return add(segment(h,smaller(one,larger(q,low)),one,995000,-928000),
                   segment(h,smaller(top,larger(q,one)),top,-970000,1037000))
    def debit(h,r):
        if r<=top[0]:return 0,0
        q=(r,r)
        return add(segment(h,top,larger(top,smaller(q,switch)),970000,-1037000),
                   segment(h,switch,larger(switch,q),69500,-61875))

    # One interval for a half side h=R sin(j*pi/(2*n)), letting j
    # increase by up to one. Return an upper bound on P and bounds on Z.
    @lru_cache(None)
    def cell(n,k,j):
        assert 0<=j<n
        assert S%n==0
        r,R=k*(S//n),(k+1)*(S//n)
        l=r*sine(j,n)[0]//S
        u=ceildiv(R*sine(j+1,n)[1],S)
        if l>=top[1] or R<=low[0]:return (0,0,0)
        left,right=(l,l),(u,u)
        cl=max(0,min(full(left)[0],full(right)[0]))
        cu=full(smaller(right,larger(left,center)))[1]
        tl=max(0,tail(left,R)[0])
        if u>R:tl=min(tl,cl)
        tu=tail(right,r)[1] if u<=r else cu
        dl=max(0,debit(left,r)[0]) if u<=top[0] else 0
        du=debit(smaller(right,top),R)[1]
        zl=4050*(l*isqrt(l*S)//S)
        zu=4050*ceildiv(u*(isqrt(u*S)+1),S)
        assert 0<=cl<=cu and 0<=tl<=tu and 0<=dl<=du
        return (max(0,cu-tl-min(dl,zl)),max(0,min(cl,zl)-tu-du),
                max(0,min(cu,zu)-tl-dl))

    hmax=full(center)[1]
    assert hmax<13400*S and 2*hmax<28350*S
    print('Upper bound for C at its maximum (decimal display):',hmax/unit)
    def check(empty):
        n=8
        arr=list(product(range(8),range(8),range(7,11)))
        history=[]
        while arr:
            assert n<=32768
            left=[]
            count=0
            for i,j,k in arr:
                if i>j or i+j>=n or k*10>=13*n or 200*(k+1)<=193*n:continue
                if not empty and i+2*j>n:continue
                count+=1
                a=cell(n,k,i+j)
                d=cell(n,k,min(n-1,i+j+1))
                if empty:
                    v=max(a[2],d[2])-cell(n,k,i)[1]-cell(n,k,j)[1]
                    if v<=710*S:continue
                else:
                    v=cell(n,k,n-1-i)[0]+cell(n,k,n-1-j)[0]+max(a[0],d[0])
                    if v<=28350*S:continue
                left.append((i,j,k))
            print('empty' if empty else 'one inside',n,count,len(left),flush=True)
            history.append((n,count,len(left)))
            n*=2
            arr=[(2*i+a,2*j+d,2*k+e) for i,j,k in left
                 for a,d,e in product((0,1),repeat=3)]
        return history
    one_inside=check(False)
    empty=check(True)
    print('Triangle boxes checked:',sum(cnt for _,cnt,_ in one_inside+empty))
    assert one_inside == [(8,40,10),(16,54,21),(32,124,30),(64,190,22),
                          (128,140,33),(256,222,43),(512,298,50),(1024,374,94),
                          (2048,714,154),(4096,1170,140),(8192,1064,0)]
    assert empty == [(8,80,57),(16,325,256),(32,1964,1320),(64,10380,5669),
                          (128,44739,13697),(256,108711,15825),(512,125886,7119),(1024,56410,8522),
                          (2048,67464,16083),(4096,127578,15826),(8192,126220,105),(16384,840,0)]
    print('Universal upper bound verified:',Q('.9696'))
    # These are independent numerical cross-checks only. They are not
    # used to close any interval or certify any inequality in the proof.
    def quadrature(h,r):
        ell,U,V = sqrt(.928/.995),sqrt(1.037/.97),sqrt(.975125/.9005)
        def integral(f,a,d):
            if d<=max(a,h):return 0.
            left=np.arccos(h/max(a,h))
            right=np.arccos(h/d)
            return quad(lambda x:f(h/cos(x)),left,right,epsabs=2e-12)[0]
        def F(t):return max(0,min(.995*t*t-.928,1.037-.97*t*t))
        def L(t):return max(0,min(.97*t*t-1.037,.0695*t*t-.061875))
        piece=integral(F,ell,min(1,r))+integral(F,1,min(U,r))
        rest=integral(F,max(ell,r),1)+integral(F,max(1,r),U)
        loss=integral(L,U,min(r,V))+integral(L,V,min(r,1.3))
        z=.00405*h**1.5
        p=max(0.,piece-min(loss,z))
        return p,p-min(piece,max(0,piece+rest-z))
    rng=np.random.default_rng(7346)
    for n in [8,32,256,1024,16384]:
        for _ in range(80):
            j=int(rng.integers(0,n))
            k=int(rng.integers(int(.965*n),int(1.30*n)))
            upper,low_z,high_z=cell(n,k,j)
            for a,r0 in [(0,0),(0,1),(1,0),(1,1),tuple(rng.random(2))]:
                r=(k+r0)/n
                h=r*np.sin(pi*(j+a)/(2*n))
                p,z=quadrature(h,r)
                assert p<=upper/unit+1e-10 and low_z/unit-1e-10<=z<=high_z/unit+1e-10
    print('Independent quadrature checked 2000 side values in 400 boxes.')
    return one_inside,empty

def radial_identity(points,triangles,level,period):
    """Numerical check of the signed triangle identity with the positive
    part f. Compare direct midpoint integration of the second crossing
    on each ray to ordinary quadrature around each triangle."""
    pts=points*period
    tri=triangles*period
    ell,U=sqrt(.928/.995),sqrt(1.037/.97)
    def F(t):
        return np.maximum(0,np.minimum(.995*t*t-.928,1.037-.97*t*t))
    score=0
    for T,inside in zip(tri,level):
        for j in range(3):
            v,w=T[(j+1)%3]-T[j],T[(j+2)%3]-T[j]
            h=np.linalg.norm(v-w)/2
            if h>=U:continue
            x=np.arctan2(np.dot(v,w),abs(v[0]*w[1]-w[0]*v[1]))
            end=abs(x)
            parts=[np.arccos(h/d) for d in [ell,1,U] if d>h]
            steps=[q for q in parts if 0<q<end]
            value=quad(lambda a:F(h/cos(a)),0,end,points=steps,epsabs=1e-12)[0]
            score+=(2 if inside==1 else -2)*np.sign(x)*value
    total=0.
    M=65536
    theta=(np.arange(M)+.5)*(2*pi/M)
    ca,sa=np.cos(theta),np.sin(theta)
    shifts=np.array(list(product((-1,0,1),repeat=2)))*period
    for p in pts:
        v=(pts[:,None,:]+shifts[None,:,:]-p).reshape(-1,2)
        d2=(v*v).sum(axis=1)
        keep=(d2>1e-16)&(d2<4*U**2)
        w=2*v[keep]/d2[keep,None]
        if len(w)<2:continue
        projections=w[:,0,None]*ca+w[:,1,None]*sa
        inv=np.partition(projections,-2,axis=0)[-2]
        total+=2*pi*np.mean(F(1/np.maximum(.1,inv)))
    print('Numerical signed triangle check:',round(score,9),round(total,9))
    assert abs(score-total)<3e-6

def cluster_constants():
    radius, sep = Q(".02"), Q("1.85")
    outer, inner = 1+radius, sep-(1+radius)
    assert 2*inner**2-outer**2 > 0 and outer**2*3 < sep**2
    assert (2*outer-sep)**2+4*(2*outer)**2*Q(22,49)**2<sep**2
    d = sep-radius
    x = Q(".212")
    assert 1-x**2/2+x**4/24 < 1-2*radius/(d*(1-radius))
    assert 6*2*x*2 <= Q(".64")*8*enclosure(1-radius**2)[0]
    assert Q(1,2)-Q(3,4)*Q(".64")==Q(".02")
    print("Cluster bounds verified with rational inequalities.")


def check_lens():
    # Independent quadrature of the doubled triangular lattice lens.
    d = sqrt(2+sqrt(3))
    lens = quad(lambda x:4*sqrt(1-x*x),d/2,1,epsabs=1.e-12)[0]
    q = (pi-6*lens)/(sqrt(3)*d*d/2)
    assert abs(q-(4*sqrt(3)-6)) < 1.e-12
    print("Doubled triangular lattice:",q)

def triple_counts():
    # Enumerate all relevant circumcircles directly on a flat unit torus.
    # Only centres inside the basic square are counted. The configurations
    # are jittered k-by-k grids, 1 site per small square. Any ball of
    # radius 1 covers at least 2 sites, so no larger circles are needed.
    rng = np.random.default_rng(25703)
    for k in [3,4,5]:
        n = k*k
        p = (np.array(list(product(range(k), repeat=2))) +
             rng.uniform(.10,.90,(n,2)))/k
        pts = np.vstack([p+x for x in product((-1,0,1), repeat=2)])
        tree = cKDTree(pts)
        counts = np.zeros(2,dtype=int)
        triangles=[]
        levels=[]
        rows = np.array(list(combinations(range(len(pts)),3)))
        for start in range(0,len(rows),16000):
            i,j,h = rows[start:start+16000].T
            o = pts[i]
            v, u = pts[j]-o, pts[h]-o
            det = 2*(v[:,0]*u[:,1]-v[:,1]*u[:,0])
            vv, uu = (v*v).sum(axis=1), (u*u).sum(axis=1)
            with np.errstate(invalid='ignore',divide='ignore'):
                shift = np.column_stack((vv*u[:,1]-uu*v[:,1],
                                         uu*v[:,0]-vv*u[:,0]))/det[:,None]
            x = o+shift
            r2 = (shift*shift).sum(axis=1)
            use = np.all((x>=0)&(x<1),axis=1)&(r2<1)&(abs(det)>1.e-10)
            dists = tree.query(x[use],k=2)[0]
            level = (dists < (np.sqrt(r2[use])[:,None]-1.e-8)).sum(axis=1)
            counts += np.bincount(level,minlength=3)[:2]
            selected=np.column_stack((i,j,h))[use][level<=1]
            triangles.extend(pts[selected])
            levels.extend(level[level<=1])
        print(n, "sites, empty and one-interior circumcircles:", counts)
        assert list(counts) == [2*n,4*n]
        radial_identity(p,np.array(triangles),levels,1.25*k)

def check_rounding():
    # Compare the grid score with direct continuous samples on the same
    # square torus, deliberately including concentrated site clusters.
    rng = np.random.default_rng(9091)
    for n in (12,24,48):
        m = n*n
        base = rng.uniform(0,m,(round(m/3),2))
        points = np.repeat(base,2,axis=0)
        points = np.vstack((points,points[:30]))  # repeated centres
        points = (points+rng.normal(0,.22,points.shape))%m
        grid = np.rint(points)%m
        old, new = cKDTree(points,boxsize=m),cKDTree(grid,boxsize=m)
        x = rng.uniform(0,m,(50000,2))
        y = np.rint(x)%m
        r = old.query(x,k=3)[0]
        for name, tree, test, delta in [
                ("sites", new, x, sqrt(0.5)),
                ("centres", old, y, sqrt(0.5)),
                ("both", new, y, sqrt(2))]:
            s = tree.query(test,k=3)[0]
            changed = ((r[:,1]<=n)&(r[:,2]>n)) ^ ((s[:,1]<=n)&(s[:,2]>n))
            difference = ((r<=n+delta).sum(axis=1)-(r<=n-delta).sum(axis=1))
            assert np.all(changed<=difference)
            print("n =",n, name, "empirical disagreement:",changed.mean())

# Proof of the global optimum for Bravais lattices.
# Integer score enclosure used outside the box.
from collections import Counter
seen = Counter()

def verify(a,h,n):
    """Lower endpoints are a/n and h/n. Both side lengths are 1/n."""
    if 9*n <= 10*a < 10*n and 15*n <= 10*h < 17*n:
        return     # handled analytically
    seen[n] += 1
    def H(j,i):
        return isqrt(10**8*max(0,16*n**4-(j*i)**2))//(2*n)
    s=0
    for i in range(2*n):
        u=H(h+1,i+1)//(a+1)
        U=H(h,i)//a+1
        v=H(h+1,4*n-i)//(a+1)
        V=H(h,4*n-i-1)//a+1
        s+=max(0,min(10000,V,20000-u))+max(0,10000-max(v,u-20000,20000-U))
    if s<=17200*n:
        return
    assert n<640
    for x in [2*a,2*a+1]:
        for y in [2*h,2*h+1]:
            verify(x,y,2*n)

def grid_proof():
    seen.clear()
    for a in range(5,20):
        for h in range(10,24):
            verify(a,h,10)
    assert [seen[10*2**i] for i in range(7)]==[208,96,104,128,160,140,100]
    print("Global lattice certificate, boxes checked by denominator:",dict(sorted(seen.items())))

# Outward-rounded interval arithmetic with arbitrary-precision integers.
UNIT = 10**32
class IV:
    def __init__(self, x, hi=None):
        if hi is not None:
            self.lo, self.hi=x,hi
        elif isinstance(x,IV):
            self.lo,self.hi=x.lo,x.hi
        else:
            t=Q(x)*UNIT
            self.lo, self.hi=t//1, -((-t)//1)
        assert self.lo<=self.hi
    def __neg__(self): return IV(-self.hi,-self.lo)
    def __add__(self,t):
        t=IV(t)
        return IV(self.lo+t.lo,self.hi+t.hi)
    __radd__=__add__
    def __sub__(self,t): return self+(-IV(t))
    def __rsub__(self,t): return IV(t)+(-self)
    def __mul__(self,t):
        t=IV(t)
        v=[a*b for a in (self.lo,self.hi) for b in (t.lo,t.hi)]
        return IV(min(v)//UNIT,-((-max(v))//UNIT))
    __rmul__=__mul__
    def recip(self):
        assert self.lo>0
        return IV(UNIT**2//self.hi,-((-UNIT**2)//self.lo))
    def __truediv__(self,t):return self*IV(t).recip()
    def __rtruediv__(self,t):return IV(t)*self.recip()
    def root(self):
        assert self.lo>=0
        return IV(isqrt(self.lo*UNIT),isqrt(self.hi*UNIT)+1)
    def asin(self):
        # arcsin x=2 arctan(x/(1+sqrt(1-x^2))) for x >= 0.
        # Apply two more arctan half-angle steps. The series error
        # after 16 terms is bounded by 8*(1/5)^33/33.
        assert 0<=self.lo and self.hi<=UNIT
        t=self/(1+(1-self*self).root())
        for _ in range(2):
            t=t/(1+(1+t*t).root())
        assert 5*t.hi<=UNIT
        f=IV(0)
        for i in range(15,-1,-1):
            f=IV(1)/(2*i+1)-t*t*f
        return 8*t*f+IV(0,8*UNIT//(33*5**33)+1)
    def abs_bound(self):return Q(max(-self.lo,self.hi),UNIT)

def lattice_constants():
    a,h,lam=map(IV,("0.96704158053629","1.65698600045258","0.069867820664235"))
    def F(x):return (1-x*x).root()
    def A(x):return (x.asin()+x*F(x))/2
    D=a*a+h*h
    z=(1/D-IV(1)/4).root()
    x=F(a)
    b=F(a/2)
    t=h/2-a*z
    G=2*A(x)-2*A(t)+A(h/2)+2*A(h-t)-A(IV(1))-A(b)
    J=-4*x+4*t-3*h/2+b
    K=2*G+a*J
    E=K-lam*a*h
    Ea=J-lam*h
    Eh=F(h/2)+a/2-4*h*z-lam*a
    for value in (E,Ea,Eh):
        assert value.abs_bound()<Q("1e-13")
    print("Lattice residual bounds (absolute):",*[float(x.abs_bound()) for x in (E,Ea,Eh)])
    # Lower Hessian bound, subtracting 0.1 I.
    zmax=enclosure(1/Q("3.06")-Q(1,4))[1]
    assert 4*Q(".9")/enclosure(Q(".19"))[1]-1/(2*enclosure(Q(3))[0])-4*zmax > Q("6.8")
    assert -Q("1.7")/(4*enclosure(1-Q(".85")**2)[0])-4*zmax > -Q("1.94")
    assert 8**2>27*Q("1.53")**2
    r=Q("1.53")
    assert Q("6.7")*(r*Q("1.5")**2-Q("2.04"))-Q("2.04")*r-r*Q("1.7")-Q(".25") > 0

def row_test():
    # Independent numerical integration over the height of the centre.
    a,h=0.96704158053629,1.65698600045258
    def chord(y):
        return 2*sqrt(max(0,1-y*y))/a
    def success(y):
        u,v=chord(y),chord(h-y)
        return max(0,min(1,2-u,v))+max(0,1-max(abs(u-2),v))
    t=h/2-a*sqrt(1/(a*a+h*h)-.25)
    y=[sqrt(1-a*a),h-1,t,h-sqrt(1-a*a/4)]
    prob=2/h*quad(success,0,h/2,points=y,epsabs=2e-13,epsrel=2e-13)[0]
    print("Numerical lattice check:",prob)
    assert abs(prob-.86026435867153)<1e-11



# Two translates of one lattice. The proof uses exact enclosures.
S=32768

def roots(z):
    # All inputs are at most 4*S**2*n**2 for n<=2048.
    assert z.dtype==np.int64 and np.all(z>=0) and np.all(z<=2**54)
    x=np.sqrt(z).astype(np.int64)
    x-=x*x>z
    assert np.all((x*x<=z)&((x+1)*(x+1)>z))
    return x

def tails(u,v,r,R,lower):
    # u,v and phase r have denominator S, output denominator 2*S.
    m=u//S + v//S
    p=u%S
    q=v%S
    z=p+q
    def overlap(x):
        # Length of the overlap between two circular intervals,
        # scaled by 2*S when their centre distance is x/S.
        return np.maximum(2*np.maximum(0,z-S),np.minimum(2*np.minimum(p,q),z-2*x))
    # Probabilities of at least one and at least three increase
    # with r. Probability of at least two decreases with r.
    l,t=(r,R) if lower else (R,r)
    odd=2*z-overlap(l)
    H1=np.where(m==0,odd,2*S)
    H2=np.where(m==0,overlap(t),np.where(m==1,2*z-overlap(S//2-t),2*S))
    if not lower:
        return H1,H2
    H3=np.where(m==1,overlap(S//2-l),np.where(m==2,odd,np.where(m>=3,2*S,0)))
    return H1,H2,H3

def survivors(boxes,n):
    # Use a/n,h/n,b/(2n),r/(2n) as lower endpoints.
    a,h,b,r=[q[:,None] for q in boxes.T]
    i=(2*np.arange(n,dtype=np.int64))[None,:]
    r=r*(S//(2*n))
    R=r+S//(2*n)
    def span(lo,hi):
        # Range of a row chord, in horizontal lattice units.
        j=np.maximum(0,np.maximum(lo,-hi))
        k=np.maximum(-lo,hi)
        def chord(x,y):
            return roots(np.maximum(0,16*n**4-x*x*y*y)*(S//(2*n))**2)
        return chord(h+1,k)//(a+1),chord(h,j)//a+1
    u,U=span(i-b-1,i+2-b)
    v,V=span(i+b,i+b+3)
    w,W=span(4*n-i-b-3,4*n-i-b)
    y,Y=span(4*n-i+b-2,4*n-i+b+1)
    x1,x2,x3=tails(u,v,r,R,True)
    y1,y2,y3=tails(w,y,r,R,True)
    X1,X2=tails(U,V,r,R,False)
    Y1,Y2=tails(W,Y,r,R,False)
    high=np.maximum(np.maximum(x1+y2-2*S,x2+y1-2*S),np.maximum(x3,y3))
    low=np.maximum(0,2*S-np.minimum(X1+Y2,X2+Y1))
    # If the guaranteed failure fraction is at least .0718,
    # the box can be discarded.
    return (high+low).sum(axis=1)*10000 < 718*n*(2*S)

def restrict(boxes,n,second):
    a,h,b,r=boxes.T
    if second:
        # beta in [.5,.6], r in [1/16,.5]. Box boundary intersection
        # tests may keep a few extra boxes on the outside.
        mask=((100*a<185*n)&(100*(a+1)>165*n)&(100*h<189*n)&
              (100*(h+1)>170*n)&(5*b<6*n)&(8*(r+1)>n))
    else:
        mask=((4*(h+1)**2>=3*a*a)&(100*a*h<=339*n*n)&((h+1)*10>=14*n)&
              (10*h<=44*n)&(100*(a+1)*(h+1)+15*(a+h+2)*n+29*n*n>=314*n*n))
        # Pairs within .04 can use the cluster theorem.
        small=(100*a>=185*n)&(625*(((r+1)*(a+1))**2+((b+1)*(h+1))**2)<=4*n**4)
        # Exceptional box B handled by regrouping and the strip estimate.
        exc=((100*a>=165*n)&(100*(a+1)<=185*n)&(100*h>=170*n)&
             (100*(h+1)<=189*n)&(5*b>=4*n)&(8*(r+1)<=n))
        mask &= ~(small|exc)
    return boxes[mask]

def certify(second=False):
    # The first range is [.5,2] x [1,4.5] x [0,.5] x [0,.5].
    # The second starts in [1.5,2] x [1.5,2] x [.5,.75] x [0,.5].
    if not second:
        boxes=np.indices((3,7,2,2),dtype=np.int64).reshape(4,-1).T+[1,2,0,0]
    else:
        boxes=np.indices((1,1,1,2),dtype=np.int64).reshape(4,-1).T+[3,3,2,0]
    offs=np.indices((2,)*4,dtype=np.int64).reshape(4,-1).T
    record=[]
    for k in range(1,12):
        n=2**k
        boxes=restrict(boxes,n,second)
        size=len(boxes)
        chunks=[]
        block=max(1,24576//n)
        for i in range(0,size,block):
            C=boxes[i:i+block]
            chunks.append(C[survivors(C,n)])
        rem=np.vstack(chunks) if chunks else boxes
        print(n,size,len(rem),flush=True)
        record.append((n,size,len(rem)))
        if not len(rem):
            return record
        boxes=(2*rem[:,None,:]+offs).reshape(-1,4)
    raise ArithmeticError("unresolved boxes")

def strip():
    # Lower Riemann sum over 64 equal subintervals.
    def rootlo(q):
        return isqrt(q.numerator*10**12//q.denominator)
    ans=Q(0)
    for j in range(1,65):
        x=Q(3*j,40*64)
        h=min(Q(189,100),1/(Q(1,2)+x))
        d=Q(rootlo(1-((Q(1,2)-x)*h)**2)+1-rootlo(1-((Q(1,2)+x)*h)**2),10**6)
        ans+=max(0,2-Q(40,33)-max(Q(1,4),d*Q(40,33)))
    ans*=Q(3,10*64)
    assert ans==Q(1600569,22000000)>Q("0.0718")
    print("Strip loss at least",ans)


# Independent sanity checks for the row and box formulas.
def spot():
    # fraction-count phase via direct membership instead of interval overlap
    u,v,r=np.meshgrid(np.arange(0,65),np.arange(0,65),np.arange(0,9),indexing="ij")
    x=np.arange(1,64,2)
    ans=np.zeros((3,*u.shape),dtype=np.int64)
    # unit horizontal spacing 64. lengths 4*u,4*v. centers at 0 and 4*r.
    for p in x:
        A=sum((abs(p-64*j)<2*u).astype('i') for j in range(-3,4))
        B=sum((abs(p-64*j-4*r)<2*v).astype('i') for j in range(-3,4))
        for k in range(3):ans[k]+=(A+B>k)
    got=tails(u*(S//16),v*(S//16),r*(S//16),r*(S//16),True)
    assert np.all(np.array(got)==ans*(S//16))
    for i,sign in enumerate((1,-1,1)):
        for ax in (0,1): assert np.all(np.diff(ans[i],axis=ax)>=0)
        assert np.all(sign*np.diff(ans[i],axis=2)>=0)
    print('Row checks by direct counting:',u.size)
def pair_exact(u,v,r):
    cuts={Q(0),Q(1)}
    for L,c in [(u,0),(v,r)]:
        for sign in [-1,1]:cuts.add((c+sign*L/2)%1)
    pts=sorted(cuts)
    raw=[Q(0),Q(0),Q(0)]
    for lo,hi in zip(pts,pts[1:]):
        x=(lo+hi)/2
        count=0
        for L,c in [(u,0),(v,r)]:
            count+=int((c+L/2-x)//1-(c-L/2-x)//1)
        for i in range(min(count,3)):raw[i]+=hi-lo
    return raw
def direct_box(idx,n):
    # Exact rational reconstruction of extremal heights and pair tails.
    a,h,b,r=map(int,idx)
    R=Q(r+1,2*n);r=Q(r,2*n)
    total=Q(0)
    for i in range(n):
        xl,xh=Q(i,n),Q(i+1,n)
        bl,bh=Q(b,2*n),Q(b+1,2*n)
        def chords(fn):
            vals=[fn(x,beta) for x in (xl,xh) for beta in (bl,bh)]
            j=min(map(abs,vals)) if min(vals)*max(vals)>0 else Q(0)
            k=max(map(abs,vals))
            def floorwidth(A,H,s):
                num=max(Q(0),4-H*H*s*s)*S*S/(A*A)
                return isqrt(num.numerator//num.denominator)
            return (Q(floorwidth(Q(a+1,n),Q(h+1,n),k),S),
                    Q(floorwidth(Q(a,n),Q(h,n),j)+1,S))
        p=chords(lambda x,b:x-b)
        q=chords(lambda x,b:x+b)
        u=chords(lambda x,b:2-x-b)
        v=chords(lambda x,b:2-x+b)
        def limits(A,B):
            low=[pair_exact(A[0],B[0],rr) for rr in [r,R]]
            high=[pair_exact(A[1],B[1],rr) for rr in [r,R]]
            return [min(z) for z in zip(*low)],[max(z) for z in zip(*high)]
        f,F=limits(p,q);g,G=limits(u,v)
        total+=max(0,1-F[0]-G[1],1-F[1]-G[0])+max(f[2],g[2],f[0]+g[1]-1,f[1]+g[0]-1)
    return total<Q("0.0718")*n
def check():
    rng=np.random.default_rng(67673)
    count=0
    for n in [2,4,8,16,32,64,128]:
        c=rng.integers([n//2,n,0,0],[2*n,9*n//2,n,n],size=(12,4))
        s=np.array([[int(1.917*n),int(1.66*n),int(.308*n),int(.67*n)],[int(1.93*n),int(1.68*n),0,0],[int(1.74*n),int(1.81*n),n-1,0]])
        boxes=np.vstack((c,s))
        bits=survivors(boxes,n)
        assert all(direct_box(box,n)==val for box,val in zip(boxes,bits))
        count+=len(boxes)
    print("Independent rational endpoint check:",count,"boxes.")

# Additional exact bounds and displayed subdivision records.
def verify_two_translates():
    # The following rational bounds use 3.14159 < pi < 3.14160.
    assert Q("3.14160") < Q(".9282") * Q("3.39")
    assert Q("3.39")**2 < 12
    assert Q(".9282")*Q("4.4")>4
    assert Q("1.4")**2*Q("1.155")+Q(".15")*Q("2.155")*Q("1.4")+Q(".29")<Q("3.14")
    assert Q("1.155")**2>Q(4,3)
    assert Q(".08") * enclosure(Q(".9996"))[0] > Q(".0235")*Q("3.39")
    assert (6+Q(".9282"))**2 < 48 < (6+Q(".9282")+Q(".0235")*Q(".000138"))**2
    assert Q("1.89")*Q(".175") < Q(".331")
    assert 4*(1-Q(".331")**2)>Q("1.85")**2
    assert 4*(1-(Q("1.70")*Q(".425"))**2)<Q("1.65")**2
    strip()
    spot()
    check()
    print("Regrouped row pairs. Each line lists n, boxes tested, boxes subdivided.")
    second=certify(True)
    assert second==[(2,2,2),(4,16,16),(8,84,84),(16,896,764),(32,9584,4094),
                    (64,54528,13759),(128,193952,12426),(256,198816,633),(512,10128,0)]
    print("Original row pairs. Each line lists n, boxes tested, boxes subdivided.")
    original=certify()
    assert original==[(2,48,45),(4,524,237),(8,3124,1016),(16,13096,4751),
                      (32,66576,15246),(64,212361,25895),(128,375517,37468),
                      (256,537116,45996),(512,638012,1642),(1024,16016,0)]
    print("All two-translate parameter ranges verified.")

# ---------------------------------------------------------------
# Additional certificates for rows and for three lattice translates
# ---------------------------------------------------------------
# Geometry coordinates are integers divided by n (or 2*n for half
# intervals). Phases are integers divided by N. Chords use denominator
# S=32768, probabilities 2*S. Use int64 even for intermediate products.
# n<=512, 2*n<=1024, geometry grid indices <=7*n. The square roots
# operate on integers at most 4*1024**2*S**2. All probability sums are
# over at most 7*n+3 bins of size <=4*S and then multiplied by <=100.
def chord_table(n):
    assert 2<=n<=1024
    j=np.arange(n+1,dtype=np.int64)
    rad=(n*n-j*j)*(4*S*S)
    v=np.sqrt(rad).astype(np.int64)
    assert np.all(v*v<=rad) and np.all(rad<(v+1)*(v+1))
    return v

def overload(u,v,w):
    # Lower bound on the probability of more than two hits.
    b=u//S+v//S+w//S
    e,f,g=u%S,v%S,w%S
    total=e+f+g
    top_two=total-np.minimum(np.minimum(e,f),g)
    result=np.select([b==0,b==1,b==2],
        [2*(total-2*S),np.maximum(total-S,2*(top_two-S)),
         2*np.maximum(np.maximum(e,f),g)],default=2*S)
    return np.maximum(0,result)

def underload(u,v,w):
    # Lower bound on the probability of fewer than two hits.
    total=u+v+w
    best=np.minimum(S,np.maximum(np.maximum(u,v),w))
    return np.maximum(0,2*S-total+np.maximum(0,2*best-total))

def three_free(A,B,C):
    return overload(A[0],B[0],C[0])+underload(A[1],B[1],C[1])

def three_paired(A,B,C,l,r):
    # Apply the two-row routine from the previous certificate. A and B
    # have mutual phase distance in [l/S,r/S]. C can depend on both.
    a,b,c=tails(A[0],B[0],l,r,True)
    d,e=tails(A[1],B[1],l,r,False)
    u,U=C
    # This routine is used only where the true third length is <=2.
    lo=np.maximum(0,2*S-np.minimum(d+2*np.maximum(U-S,0),e+2*np.minimum(U,S)))
    hi=np.maximum(c,np.maximum(a+2*np.maximum(u-S,0),b+2*np.minimum(u,S))-2*S)
    return lo+hi

def row_strip(box,n,N):
    # Three coordinates: right half only, target loss 3/40.
    # Five coordinates: both halves, target loss 2/25.
    a,g,h=[v[:,None] for v in box.T[:3]]
    both=box.shape[1]==5
    j=np.arange(max(g.max(),h.max()),dtype=np.int64)[None,:]
    table=chord_table(2*n)
    def length(i,extra):
        lo=table[np.clip(i+extra,0,2*n)]//(2*a+2)
        hi=table[np.clip(i,0,2*n)]//(2*a)+1
        return lo,hi
    B=length(j,1)
    if both:
        l,r=[v[:,None] for v in box.T[3:]]
        # r is the distance in phase from the centre row to the left.
        # The two outer phases can be on the same or opposite sides.
        v=np.maximum(0,np.abs(l-r)-1)
        z=np.maximum(np.abs(l-r)+1,np.minimum(l+r+2,N-l-r))
        assert S%N==0
        scale=S//N
    def half(g,h,phase):
        A=length(2*g+j,3)
        C=length(2*h-j-1,3)
        result=three_free(A,B,C)
        if both:
            near=three_paired(B,C,A,phase*scale,(phase+1)*scale)
            outer=three_paired(A,C,B,v*scale,z*scale)
            result=np.maximum(result,np.where(a>=n,np.maximum(near,outer),0))
        return np.where(j<h,result,0).sum(axis=1)
    if both:
        loss=half(g,h,l)+half(h,g,r)
        return 25*loss<2*(g+h+2).ravel()*(2*S)
    return 40*half(g,h,None)<3*(h+1).ravel()*(2*S)

def preliminary(box,n):
    a,g,h,k=box.T
    H=g+h+k
    b=np.select([a>=2*n,a>=n,3*a>=2*n],[453,406,368],default=336)
    keep=(g<=h)&(h<=k)&(H<7*n)&(4*(H+3)**2>=3*a*a)
    keep&=(100*a*H<=513*n*n)&(100*(a+1)*(H+3)>=b*n*n)
    keep&=((H+3>2*n)|(a>=2*n))
    return box[keep]

def projected(box,n):
    # One row class at a time, including its previous or next copy.
    a,g,h,k=[v[:,None] for v in box.T]
    T=chord_table(n)
    def pair(i,delta,j,eps):
        def val(q):
            return T[np.clip(q,0,n)]
        # Each of the two integer square roots loses less than 1.
        # Use floor((D1+D2+1)/a)+1 to bound their exact scaled sum.
        return (val(i+delta)//(a+1)+val(j+eps)//(a+1),
                (val(i)+val(j)+1)//a+1)
    score=0
    for x,y,z in [(g,h,k),(h,k,g),(k,g,h)]:
        if x.max()==0:
            continue
        j=np.arange(x.max(),dtype=np.int64)[None,:]
        A=pair(j,1,x+y+z-j-1,4)
        B=pair(x-j-1,2,y+z+j,3)
        C=pair(x+y-j-1,3,z+j,2)
        score+=np.where(j<x,three_free(A,B,C),0).sum(axis=1)
    return 25*score<2*(g+h+k+3).ravel()*(2*S)

def fixed_gap(box,n):
    # Here a>=2, all gaps belong to [.5,1], H>=2.
    a,g,h,k=[q[:,None] for q in box.T]
    T=chord_table(n)
    N=max(4,n//8)
    assert S%N==0
    def length(d,extra):
        return (T[np.clip(d+extra,0,n)]//(a+1),
                np.minimum(S,T[np.clip(d,0,n)]//a+1))
    def J(x,y,s):
        return np.maximum(np.maximum(0,2*(x+y-S)),np.minimum(2*np.minimum(x,y),x+y-2*s))
    score=0
    for x,y,z in [(g,h,k),(h,k,g),(k,g,h)]:
        j=np.arange(x.max(),dtype=np.int64)[None,:]
        u,U=length(j,1)
        v,V=length(x-j-1,2)
        w1,W1=length(x+y-j-1,3)
        w2,W2=length(z+j,2)
        w,W=np.maximum(w1,w2),np.maximum(W1,W2)
        f=three_free((u,U),(v,V),(w,W))
        out=None
        for i in range(N//2):
            r=i*(S//N)
            R=r+S//N
            # The endpoints have Bernoulli counts. The two tails are
            # u+v-J and J. Apply the same bound as three_paired().
            upper=J(U,V,r)
            lower=J(u,v,R)
            lo=np.maximum(0,2*S-np.minimum(2*(U+V)-J(U,V,R),upper+2*W))
            hi=np.maximum(0,lower+2*w-2*S)
            error=np.where(j<x,np.maximum(f,lo+hi),0).sum(axis=1)
            out=error if out is None else np.minimum(out,error)
        score+=out
    return 25*score<2*(g+h+k+3).ravel()*(2*S)

def certificate(kind):
    # n, initial lower indices, number of indices along each axis
    n,base,sizes={
        'halves':(2,(1,1,1),(2,3,3)),
        'strips':(4,(2,2,2,0,0),(10,6,6,2,2)),
        'projection':(2,(1,0,0,0),(4,5,7,14)),
        'gaps':(4,(8,2,2,2),(2,2,2,2))
    }[kind]
    dim=len(base)
    B=np.indices(sizes,dtype=np.int64).reshape(dim,-1).T+np.array(base,dtype=np.int64)
    record=[]
    while n<=512:
        N=max(4,n//4)
        if kind in ('halves','strips'):
            g,h=B[:,1],B[:,2]
            cond=(3*(g+1)>2*n)&(3*(h+1)>2*n)
            if kind=='strips':
                cond&=g<=h
            B=B[cond]
        else:
            B=preliminary(B,n)
            a,g,h,k=B.T
            if kind=='projection':
                B=B[~((3*g>=2*n)|((a>=2*n)&(g*2>=n)&(k+1<=n)&(g+h+k>=2*n)))]
            else:
                B=B[g+h+k+3>=2*n]
        def solve(batch):
            if kind in ('halves','strips'):
                return row_strip(batch,n,N)
            survivors=projected(batch,n)
            if kind=='gaps' and survivors.any():
                survivors[survivors]=fixed_gap(batch[survivors],n)
            return survivors
        total=len(B)
        block=max(3,24000//n)
        if total:
            B=B[np.concatenate([solve(B[i:i+block]) for i in range(0,total,block)])]
        record.append((n,total,len(B)))
        print(kind,n,total,len(B),flush=True)
        if not len(B):
            return record
        split=(2,)*dim
        if kind=='strips' and n<16:
            split=(2,2,2,1,1)
        offs=np.indices(split,dtype=np.int64).reshape(dim,-1).T
        B=(B[:,None,:]*np.array(split,dtype=np.int64)+offs).reshape(-1,dim)
        n*=2
    raise ArithmeticError("unresolved boxes")

def short_gap():
    # Lower sums in t on [-b/2, sqrt(7)/4-b], with sqrt(7)/4
    # rounded down to .6614. This is inside the true integration interval.
    assert Q(".6614")**2<Q(7,16)
    def integral(b):
        start,end=-b/2,Q(".6614")-b
        step=(end-start)/4096
        value=Q(0)
        for i in range(4096):
            t=max(abs(start+i*step),abs(start+(i+1)*step))
            value+=Q(4,3)*enclosure(1-t*t)[0]-1
        return value*step
    bound=[integral(b) for b in (Q(0),Q(1,3),Q(2,3))]
    assert all(x>t for x,t in zip(bound,map(Q,('.151','.155','.1009'))))
    print("One-sided guaranteed losses, lower bounds:", list(map(float,bound)))
    # Use 3.14159<pi<3.14160 in the initial parameter bounds.
    p=Q("3.14159")
    assert 3*Q("3.14160")<Q("5.13")*Q("1.84")
    for cap,b in [(3,453),(6,406),(9,368),(12,336)]:
        assert 3*p>Q(b,100)*(2+Q(2,25)*(cap-2))
    assert 3*p>Q(78,25)*Q("2.08")+Q(".08")*36
    assert Q("5.13")**2<Q(3,4)*Q("2.5")**4

def direct_rows():
    # Sweep every interval in x for random triples with exactly dyadic
    # lengths and phases. The intervals have endpoints on a grid of
    # mesh 1/32, so sampling midpoints here gives exact horizontal areas.
    rng=np.random.default_rng(82933)
    cases=12000
    u=rng.integers(0,65,size=(3,cases),dtype=np.int64)
    v=rng.integers(0,16,size=(3,cases),dtype=np.int64)
    u[:,:cases//2]%=33
    count=np.zeros((32,cases),dtype=np.int64)
    for i in range(3):
        diff=np.arange(1,64,2,dtype=np.int64)[:,None]-4*v[i]
        for k in range(-3,4):
            count+=(np.abs(diff-64*k)<2*u[i])
    small=(count<2).sum(axis=0)*(2*S//32)
    large=(count>2).sum(axis=0)*(2*S//32)
    w=u*(S//16)
    assert np.all(underload(*w)<=small)
    assert np.all(overload(*w)<=large)
    phase=np.abs(v[0]-v[1])
    t=np.minimum(phase,16-phase)*(S//16)
    bound=three_paired(*[(p,p) for p in w],t,t)
    ok=u[2]<=32
    assert np.all(bound[ok]<=small[ok]+large[ok])
    # The two row marginals need not come from the same unshifted
    # period. Compare the paired loss to a rational endpoint sweep.
    for k in range(120):
        p,q,r=map(int,u[:,k])
        sr=Q(int(t[k]),S)
        T=pair_exact(Q(p,16),Q(q,16),sr)
        a=min(1,Q(r,16))
        b=min(1,max(0,Q(r,16)-1))
        loss=max(0,1-T[0]-b,1-T[1]-a)+max(T[2],T[0]+b-1,T[1]+a-1)
        assert loss*2*S==int(bound[k])
    print("Verified row bounds on",cases,"direct sweeps and 120 rational tail examples.")

def direct_endpoints():
    # Independent check of the interval geometry by enumerating all
    # endpoint choices. The integer distance offsets are in units 1/n.
    rng=np.random.default_rng(93895)
    N=0
    for n in [2,4,8,16,32,64,128,256,512]:
        for _ in range(50):
            x,y,z=map(int,rng.integers(1,2*n+1,size=3))
            j=int(rng.integers(0,x))
            dist=[(J,X+Y+Z-J,X-J,Y+Z+J,X+Y-J,Z+J)
                  for X,Y,Z,J in product(*[(i,i+1) for i in [x,y,z,j]])]
            expected=[(j,1),(x+y+z-j-1,4),(x-j-1,2),(y+z+j,3),
                      (x+y-j-1,3),(z+j,2)]
            for values,(q,delta) in zip(zip(*dist),expected):
                assert min(values)==q and max(values)==q+delta
            dist=[(2*Y+J,J,2*X-J) for X,Y,J in product(*[(i,i+1) for i in [x,y,j]])]
            for values,(q,delta) in zip(zip(*dist),[(2*y+j,3),(j,1),(2*x-j-1,3)]):
                assert min(values)==q and max(values)==q+delta
            N+=1
    print("Checked height ranges at all corners of",N,"sample boxes.")


def row_certificates():
    direct_rows()
    direct_endpoints()
    short_gap()
    expected = [(2, 18, 18), (4, 144, 47), (8, 352, 84), (16, 672, 141), (32, 1104, 55)] + \
               [(64, 440, 80), (128, 628, 61), (256, 488, 0)]
    got=certificate('halves')
    assert got==expected
    expected = [(4, 840, 196), (8, 1106, 298), (16, 2202, 782), (32, 19696, 1861), (64, 57544, 1891)] + \
               [(128, 46368, 1736), (256, 53192, 329), (512, 2632, 0)]
    got=certificate('strips')
    assert got==expected
    expected = [(2, 172, 63), (4, 456, 147), (8, 1507, 439), (16, 4491, 961), (32, 10713, 1491)] + \
               [(64, 13466, 1862), (128, 16128, 1274), (256, 8154, 202), (512, 68, 0)]
    got=certificate('projection')
    assert got==expected
    expected = [(4, 8, 8), (8, 57, 57), (16, 487, 438), (32, 4874, 2113), (64, 26369, 3143)] + \
               [(128, 38754, 275), (256, 1203, 0)]
    got=certificate('gaps')
    assert got==expected
    print("All four row certificates complete.")

if __name__=="__main__":
    import sys
    if "--rows-only" in sys.argv:
        row_certificates()
        sys.exit(0)
    angular_certificates()
    triple_counts()
    check_lens()
    if "--angular-only" in sys.argv:
        sys.exit(0)
    row_certificates()
    grid_proof()
    lattice_constants()
    row_test()
    cluster_constants()
    check_rounding()
    verify_two_translates()
