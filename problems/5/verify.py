"""Interval certificate for Portal Placement Game, parts (c) and (d).
Run with Python 3.10+ (standard library only). No floating-point estimates
enter the verdict. An unproved inequality raises an exception.

The solution at index.html defines h=2x-1, k=2p-1 and z=k/h.
For each half of the region minus_half_D gives -P_k/(1-h), and
half_H gives P_kk/(1-h). Dsum combines the first derivatives with
opposite signs to account for reflection. Each rectangle tested by
split() covers all its real parameter values. The Taylor integrator
is used only for tight endpoint and example checks.
"""
from fractions import Fraction
from functools import lru_cache
from math import comb, isqrt

Q = 1 << 84


class I:
    """Closed interval [lo/Q,hi/Q]. Every quotient rounds outwards."""
    __slots__ = ('lo', 'hi')

    def __init__(self, lo, hi):
        if lo > hi:
            raise ValueError("empty interval")
        self.lo, self.hi = lo, hi

    def __repr__(self):
        # The displayed decimal endpoints also round outwards.
        scale = 10**16

        def fmt(i):
            return ('-' if i < 0 else '')+f'{abs(i)//scale}.{abs(i)%scale:016d}'
        lo = self.lo*scale//Q
        hi = -((-self.hi*scale)//Q)
        return f'[{fmt(lo)}, {fmt(hi)}]'

    def __neg__(self):
        return I(-self.hi, -self.lo)

    def __add__(self, other):
        if isinstance(other, int):
            return I(self.lo+other*Q, self.hi+other*Q)
        if not isinstance(other, I):
            return NotImplemented
        return I(self.lo+other.lo, self.hi+other.hi)
    __radd__ = __add__

    def __sub__(self, other):
        return self + (-other)

    def __rsub__(self, other):
        return -self + other

    def __mul__(self, other):
        if isinstance(other, int):
            if other < 0:
                return -self * (-other)
            return I(self.lo*other, self.hi*other)
        if not isinstance(other, I):
            return NotImplemented
        a, b, c, d = self.lo, self.hi, other.lo, other.hi
        if min(a, c) >= 0:
            return I(a*c//Q, -((-b*d)//Q))
        v = (a*c, a*d, b*c, b*d)
        return I(min(v)//Q, -((-max(v))//Q))
    __rmul__ = __mul__

    def __truediv__(self, other):
        if isinstance(other, int):
            if other <= 0:
                raise ValueError("positive divisor required")
            return I(self.lo//other, -((-self.hi)//other))
        if not isinstance(other, I):
            return NotImplemented
        if other.lo <= 0:
            raise ValueError(f"positive divisor required, got {other}")
        return I(self.lo*Q//(other.hi if self.lo >= 0 else other.lo),
                 -((-self.hi*Q)//(other.lo if self.hi >= 0 else other.hi)))

    def __rtruediv__(self, other):
        return I(other*Q, other*Q)/self

    def __pow__(self, n):
        if n < 0:
            raise ValueError(n)
        if n == 0:
            return ONE
        if n == 1:
            return self
        if self.lo >= 0:
            d = Q**(n-1)
            return I(self.lo**n//d, -((-self.hi**n)//d))
        return self*(self**(n-1))

    def sqrt(self):
        return I(isqrt(self.lo*Q), isqrt(self.hi*Q)+1)

    def halves(self):
        m = (self.lo+self.hi)//2
        return I(self.lo, m), I(m, self.hi)

    def left(self):
        return I(self.lo, self.lo)

    def right(self):
        return I(self.hi, self.hi)


def box(l, u=None):
    if u is None:
        u = l
    return I(Q*Fraction(str(l))//1, -((-Q*Fraction(str(u)))//1))

ONE = I(Q, Q)
ZERO = I(0, 0)


@lru_cache(None)
def asin_coeffs(n):
    return [box(Fraction(comb(2*j, j), 4**j*(2*j+1))) for j in range(n)]


def asin(t, n=8):
    # For 0 <= t <= 1/2 the tail after n terms is at most
    # t^(2n+1)/(1-t^2), since each coefficient is at most one.
    if t.lo < 0 or t.hi > Q//2:
        raise ValueError(t)
    v = t*t
    s = I(0, (1/(1-v)).hi)
    for c in reversed(asin_coeffs(n)):
        s = c+v*s
    return t*s

PI = 6*asin(ONE/2, 48)


def arc(r, n=8):
    return PI+2*asin(r/2, n)


def bound(h, z):
    # k=hz. The upper integration limit a decreases in h, increases in z.
    # r=1-a. Clamp to the known domain, including at z=1.
    k = h*z
    al = (1-h.right())/(1-h.right()*z.left())
    au = (1-h.left())/(1-h.left()*z.right())
    a = I(max(0, al.lo), min(Q, au.hi))
    return k, a, 1-a


def boundary(a, order):
    # B, B', B'' with derivatives in a
    r = 1-a
    L = arc(r, 32 if order == 1 else 8)
    w = 1/(4-r*r).sqrt()
    C = a*(3*a-2)
    B = C*L-2*a**3*w
    dw = -r*w**3
    B1 = (6*a-2)*L-2*C*w-6*a*a*w-2*a**3*dw
    if order == 1:
        return B, B1
    ddw = w**3+3*r*r*w**5
    B2 = 6*L-4*(6*a-2)*w-2*C*dw-12*a*w-12*a*a*dw-2*a**3*ddw
    return B, B1, B2


@lru_cache(None)
def panels(n, j):
    # Integration on [0,1] with exact weight u^j, u=t/a
    return [(box(Fraction(i, n), Fraction(i+1, n)),
             box(Fraction((i+1)**(j+1)-i**(j+1), (j+1)*n**(j+1))))
            for i in range(n)]


def fourth(h, z, n, upper):
    """When upper=True only the upper endpoint is a bound."""
    # Fourth k derivative, one half. U=s^2-1, V=1-t^2.
    k, a, r = bound(h, z)
    d = 1-k
    B, B1, B2 = boundary(a, 2)
    w = 1/(4-r*r).sqrt()
    # g and gp here are q(a) and its derivative from the solution.
    g = a*a*(1+r)/(2+r)*w
    gp = (2*a*(1+r)/(2+r)-a*a/(2+r)**2)*w-a*a*(1+r)/(2+r)*r*w**3
    # The endpoint contribution to P_kk is (B(a)+k*Z(a))/(1-k)^2.
    Z = 2*a*a*w
    Z1 = 4*a*w-2*a*a*r*w**3
    Z2 = 4*w-8*a*r*w**3+2*a*a*(w**3+3*r*r*w**5)
    b = (6*(B+k*Z)+6*a*(B1+k*Z1)+a*a*(B2+k*Z2))/d**4
    b += 2*(2*Z+a*Z1)/d**3+(2*a*g+a*a*gp)/d**2
    if not upper:
        jss = ((2*(1+r)**2+1)*(2-r)-(2+r))*w/(2*r*r*(2+r)**2)
        b -= a**4*jss/d
    # In upper mode drop the negative endpoint term and use the sign
    # J_sss <= 0 on subintervals that are too wide to give a tighter bound.
    total = ZERO
    for u, weight in panels(n, 4):
        t = a*u
        e = h*(1-z*t)
        s = 1+e
        U = e*(2+e)
        V = 1-t*t
        if upper:
            # -J_sss is nonnegative. Only use lower bounds on it here.
            numer = 3*s*((2*s*s+3)*V-U)
            if numer.lo <= 0:
                continue
            denom = 2*U.right()**3*(U.right()*V.right()).sqrt()
            if denom.lo <= 0:
                raise ValueError("too small")
            total += weight*numer.left()/denom
        else:
            total += weight*3*s*((2*s*s+3)*V-U)/(2*U**3*(U*V).sqrt())
    return b-a**5*total


def half_H(h, z, n):
    # P_kk divided by 1-h
    k, a, r = bound(h, z)
    total = ZERO
    for u, weight in panels(n, 2):
        t = a*u
        e = h*(1-z*t)
        s = 1+e
        U = e*(2+e)
        V = 1-t*t
        total += weight*s*(U-V)/(2*U*(U*V).sqrt())
    L = arc(r)
    return ((3*a-2)*L-2*a*(a-k)/(4-r*r).sqrt())/(1-k)**3+a*a/(1-k)*total


def kernel(R):
    # J=(sqrt(R)+1/sqrt(R))/2 has its minimum at 1.

    def val(y):
        return (y+1)/(2*y.sqrt())
    l, r = val(R.left()), val(R.right())
    return I(Q if R.lo <= Q <= R.hi else min(l.lo, r.lo), max(l.hi, r.hi))


def minus_half_D(h, z, n):
    # -P_k divided by 1-h. The sign reverses on reflection.
    k, a, r = bound(h, z)
    total = ZERO
    for u, weight in panels(n, 1):
        t = a*u
        # (s-1)/(1-t) = h + (1-k)*r*t/(1-t), increasing in t.
        # Use h <= (s-1)/(1-t) <= 1 even when t reaches 1.
        c = h+(1-k)*r*t.left()/(1-t.left())
        m = Q if t.hi == Q else min(Q, (h+(1-k)*r*t.right()/(1-t.right())).hi)
        R = I(c.lo, m)*(2+h*(1-z*t))/(1+t)
        total += weight*kernel(R)
    return (r*arc(r)+(1-h)*total)/(1-k)**2


def split(test, h, z, depth=0):
    """Bisect until the claim holds throughout every box, or fail."""
    if test(h, z):
        return 1
    if depth >= 32:
        raise ValueError(f'{test.__name__} unresolved at {h}, {z}')
    if (h.hi-h.lo)*4 > z.hi-z.lo:
        return sum(split(test, w, z, depth+1) for w in h.halves())
    return sum(split(test, h, w, depth+1) for w in z.halves())


def low4(h, z):
    return (fourth(h, z, 24, True)+fourth(h, -z, 24, True)).hi < 0


def mid4(h, z):
    return (fourth(h, z, 24, False)+fourth(h, -z, 24, False)).lo > 0


def inc(h, z):
    return (half_H(h, z, 16)+half_H(h, -z, 16)).lo > 0


def Dsum(h, z, n=16):
    return minus_half_D(h, -z, n)-minus_half_D(h, z, n)


def positive(h, z):
    return Dsum(h, z, 32).lo > 0


def no_peak(h, z):
    # Avoid evaluating J_s at a tip. A nonzero D suffices there.
    if z.hi*100 <= 97*Q and inc(h, z):
        return True
    t = Dsum(h, z)
    return t.lo > 0 or t.hi < 0


def highH(h, z):
    return (half_H(h, z, 12)+half_H(h, -z, 12)+box('.8')).hi < 0


def highD(c):

    def check(h, z):
        if (h*z).lo >= box('.8').hi:
            # Analytic tail bound in the solution. Here k >= 4/5.
            upper = (4*PI/3+ONE/5)/(9*ONE/5)**2-5*ONE/2
            return (upper-h*c).hi < 0
        if (h*z).hi >= Q:
            return False
        return (Dsum(h, z)-h*c).hi < 0
    return check


def broad():
    # Test enclosures also cover the parameter limits h=0 and h=1
    # when needed. Derivative claims apply to 0<h<1, with higher
    # k derivatives only in the interior |k|<h.
    tests = [
        (low4, '0', '.11', '0', '1', "A_kkkk < 0"),
        (inc, '.11', '.26', '0', '.4', "A_kk > 0"),
        (positive, '.11', '.26', '.4', '1', "A_k > 0"),
        (mid4, '.26', '.4', '0', '.5', "A_kkkk > 0"),
        (no_peak, '.26', '.4', '.5', '1', "A_kk > 0 or A_k nonzero"),
        (highH, '.4', '1', '0', '.4', "H < -0.8"),
        (highD(box('-.4')), '.4', '1', '.4', '.7', "D < -0.4 h"),
        (highD(0), '.4', '1', '.7', '.85', "D < 0"),
        (highD(1), '.4', '1', '.85', '1', "D < h"),
    ]
    for f, l, r, b, t, description in tests:
        count = split(f, box(l, r), box(b, t))
        print(f'h=[{l},{r}], z=[{b},{t}]  {description}  ({count} boxes)')


def center(h, derivative):
    # C = (s^2-1)^(3/2) A_kk(h,0)/s.
    a = 1-h
    s = 1+h
    V = h*(2-h)
    U = h*(2+h)
    B, B1 = boundary(a, 1)
    # asin(a)=pi/2-2 asin(sqrt(h/2))
    m2 = (PI/2-2*asin((h/2).sqrt(), 32)-a*V.sqrt())/2
    if derivative:
        return (2*U.sqrt()*((3-U/(s*s))*B-U*B1/s)
                +2*s*m2-2*h*h.sqrt()*a*a/(2-h).sqrt())
    m4 = (3*m2-a**3*V.sqrt())/4
    return 2*U*U.sqrt()*B/s+(U-1)*m2+m4


def edge_slope(h):
    # d A_k(h,h)/dh, with the two limits 1 and a=(1-h)/(1+h)
    a = (1-h)/(1+h)
    r = 1-a
    g = r*arc(r)
    gp = arc(r)+2*r/(4-r*r).sqrt()
    adot = -2/(1+h)**2
    result = -(3-h)*g/(1+h)**3-adot*(a*gp/(1+h)-2*a/(4-r*r).sqrt())
    for u, w in panels(64, 1):
        t = a*u
        s = 1+h*(1+t)
        U = h*(1+t)*(s+1)
        V = 1-t*t
        result += w*a*a*(1+t)*s*(U-V)/(2*U*(U*V).sqrt())
        s = 1+h*(1-u)
        R = h*(s+1)/(1+u)
        result -= w*s*(R-1)/(2*R*R.sqrt()*(1+u))
    return result


def gap_slope(h):
    # d [A(h,h)-A(h,0)]/dh
    a = (1-h)/(1+h)
    r = 1-a
    result = 2*r*arc(r)/(1+h)**2-2*h*arc(h)
    for u, w in panels(64, 0):
        t = a*u
        result += w*(a*(1+t)*kernel(h*(2+h*(1+t))/(1-t))
                   +(1-u)*kernel(h*(2+h*(1-u))/(1+u))
                   -2*(1-h)*kernel(h*(2+h)/(1-((1-h)*u)**2)))
    return result


def certify_slope(func, h, direction, depth=0):
    if (func(h)*direction).lo > 0:
        return 1
    if depth >= 22:
        raise ValueError(f'{func.__name__} unresolved at {h}')
    return sum(certify_slope(func, t, direction, depth+1) for t in h.halves())


def slopes():
    for label, fun, h, sgn in [
        ("C increasing", lambda h: center(h, True), box(0, '.11'), 1),
        ("E increasing", edge_slope, box('.058', '.11'), 1),
        ("Gap decreasing", gap_slope, box('.26', '.4'), -1),
    ]:
        print(label, certify_slope(fun, h, sgn), "intervals")


class Jet:
    """Taylor coefficients through order N in the integration variable."""
    N = 10

    def __init__(self, c):
        self.c = c

    def __add__(self, other):
        if isinstance(other, Jet):
            return Jet([a+b for a, b in zip(self.c, other.c)])
        return Jet([self.c[0]+other]+self.c[1:])
    __radd__ = __add__

    def __neg__(self):
        return Jet([-t for t in self.c])

    def __sub__(self, other):
        return self+(-other)

    def __rsub__(self, other):
        return -self+other

    def __mul__(self, other):
        if not isinstance(other, Jet):
            return Jet([a*other for a in self.c])
        return Jet([sum((self.c[i]*other.c[j-i] for i in range(j+1)), ZERO)
                    for j in range(self.N+1)])
    __rmul__ = __mul__

    def __truediv__(self, other):
        if not isinstance(other, Jet):
            return Jet([a/other for a in self.c])
        y = []
        for j, a in enumerate(self.c):
            y.append((a-sum((other.c[i]*y[j-i] for i in range(1, j+1)), ZERO))/other.c[0])
        return Jet(y)

    def sqrt(self):
        y = [self.c[0].sqrt()]
        for j in range(1, self.N+1):
            y.append((self.c[j]-sum((y[i]*y[j-i] for i in range(1, j)), ZERO))/(2*y[0]))
        return Jet(y)


def integrate(f, n, levels=0):
    if n <= 0 or n%2 or levels < 0 or Jet.N%2:
        raise ValueError('Use positive even panel and Taylor orders')
    # Taylor's theorem on each panel. Odd powers integrate to zero.
    # Enclose coefficient N on the entire panel for the remainder.
    result = ZERO
    # Optional additional panels near 1 where the oval approaches a focus.
    for level in range(levels+1):
        count = n*2**level
        first = 0 if level == 0 else count-n
        last = count if level == levels else count-n//2
        for i in range(first, last):
            m = box(Fraction(2*i+1, 2*count))
            u = box(Fraction(i, count), Fraction(i+1, count))

            def coeffs(x):
                return f(Jet([x, ONE]+[ZERO]*(Jet.N-1))).c
            c = coeffs(m)
            c[-1] = coeffs(u)[-1]
            result += sum((c[j]/((j+1)*(2*count)**j*count) for j in range(0, Jet.N+1, 2)), ZERO)
    return result


def edge(h):
    # A_k(h,h). For t=u at k=h, cancel the factor 1-u in R.
    a = (1-h)/(1+h)
    r = 1-a

    def f(u):
        t = a*u
        R = h*(2+h*(1+t))/(1-t)
        P = h*(2+h*(1-u))/(1+u)
        return u*(a*a*(R+1)/(2*R.sqrt())-(P+1)/(2*P.sqrt()))
    return a*r*arc(r, 32)/(1+h)+integrate(f, 32)


def half_area(h, k, tip=False, levels=0):
    a = ONE if tip else (1-h)/(1-k)
    r = 1-a
    cap = r*r*(arc(r, 32)/2+r*(4-r*r).sqrt()/4)

    def f(u):
        t = a*u
        e = h-k*t
        root = (1-t)*(h*(2+e)*(1+t)).sqrt() if tip else (e*(2+e)*(1-t*t)).sqrt()
        return a*root*(1+h-2*k*t)/2
    return cap+integrate(f, 16, levels)


def gap(h):
    return half_area(h, h, True)+half_area(h, -h)-2*half_area(h, ZERO)


def roots():
    for label, fun, sign, lo, hi in [
        ('alpha', lambda h: center(h, False), 1, '0.5291165831', '0.5291165833'),
        ('beta', edge, 1, '0.5489770997', '0.5489770999'),
        ('gamma', gap, -1, '0.6703698760', '0.6703698763')]:
        l, r = fun(2*box(lo)-1), fun(2*box(hi)-1)
        print(label, lo, hi, l, r, flush=True)
        if (l*sign).hi >= 0 or (r*sign).lo <= 0:
            raise ValueError('Root bracket failed')


def minus_slope(h, k):
    a = (1-h)/(1-k)
    r = 1-a

    def f(u):
        t = a*u
        e = h-k*t
        R = e*(2+e)/(1-t*t)
        return a*t*(R+1)/(2*R.sqrt())
    return a*r*arc(r, 32)/(1-k)+integrate(f, 32, 7)


def examples():
    # The two decimals per interior example are trial bracket endpoints.
    # The derivative sign checks below prove that each bracket is valid.
    # For the other rows use the regimes established above.
    interior = {
        53: ('0.5104678163', '0.5104678166'),
        54: ('0.5366176339', '0.5366176342'),
    }
    for i in [51, 53, 54, 55, 60, 62, 65, 67, 68, 70, 80, 90, 99]:
        x = box(Fraction(i, 100))
        h = 2*x-1
        symmetric = 2*half_area(h, ZERO, levels=5)
        if i in interior:
            p = box(*interior[i])
            k = 2*p-1

            def slope(w):
                return minus_slope(h, -w)-minus_slope(h, w)
            if slope(k.left()).lo <= 0 or slope(k.right()).hi >= 0:
                raise ValueError('Interior bracket failed')
            area = half_area(h, k, levels=6)+half_area(h, -k, levels=6)
        elif 55 <= i <= 67:
            p = x
            area = half_area(h, h, True)+half_area(h, -h)
        else:
            p = ONE/2
            area = symmetric

        def rounded(v):
            lo = (2*v.lo*10**6+Q)//(2*Q)
            hi = (2*v.hi*10**6+Q)//(2*Q)
            if lo != hi:
                raise ValueError("Inconclusive rounding")
            return f"{lo//10**6}.{lo%10**6:06d}"
        print(f"0.{i}    {rounded(p)}   {rounded(symmetric)}   {rounded(area)}")


if __name__ == '__main__':
    broad()
    slopes()
    roots()
    print('x       p          symmetric  unrestricted')
    examples()
    print("All interval checks passed.")
