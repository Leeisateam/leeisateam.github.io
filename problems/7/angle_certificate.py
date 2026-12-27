"""Reproducible checks for Maximising the Mean Smallest Angle.

Run python angle_certificate.py [small|lower|upper|all]. Default is all.
Use a normal interpreter with assertions enabled. No input files or network.
Tested with Python 3.12, numpy 2.3.5, scipy 1.17.0, sympy 1.14.0,
highspy 1.16.1, python-flint 0.9.0 and numba 0.68.1.

The small cases use integer-verified LP certificates. The program will
stop if the solver fails to supply a sufficiently good candidate. The
order of simplex pivots can depend on package versions. Arb balls provide
outward bounds. The lower bound uses the 54 rings in the entry. The upper
bound is a bisection calculation with certified interpolation errors.
"""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
if not __debug__:
    raise RuntimeError("Run without -O, since the verifier uses assertions.")
from fractions import Fraction as F
from numba import njit, prange, set_num_threads, config
from itertools import combinations_with_replacement
import sys, itertools, time
from math import comb
from itertools import combinations
from functools import lru_cache
from multiprocessing import Pool
from collections import Counter
import numpy as np
import highspy as hp
from scipy.optimize import linprog
from scipy.sparse import csr_matrix
from flint import arb, acb, ctx
from sympy import cyclotomic_poly, Symbol, rem, Poly
from pathlib import Path
import os, tempfile

ctx.prec = 150


@lru_cache(None)
def basis(n):
    E = list(combinations(range(n), 2))
    T = list(combinations(range(n), 3))
    D = np.zeros((len(T), 3, len(E)), dtype=np.int32)
    B = np.zeros((len(T), 3), dtype=np.int32)
    B[:, 1] = 1
    for t, (i, j, k) in enumerate(T):
        if i == 0:
            D[t, 0, E.index((0, k))] += 1
            D[t, 0, E.index((0, j))] -= 1
            D[t, 1, E.index((0, j))] += 1
            D[t, 1, E.index((j, k))] -= 1
            D[t, 2, E.index((j, k))] += 1
            D[t, 2, E.index((0, k))] -= 1
        else:
            D[t, 0, E.index((i, k))] += 1
            D[t, 0, E.index((i, j))] -= 1
            D[t, 1, E.index((i, j))] += 1
            D[t, 1, E.index((j, k))] -= 1
            D[t, 2, E.index((j, k))] += 1
            D[t, 2, E.index((i, k))] -= 1
    return E, T, D, B


def signs(m):
    """Build the possible orientation tables a sign at a time."""
    # patterns with m positions
    S = np.ones((1, 0), dtype=np.int8)
    for j in range(2, m):
        T = list(combinations(range(j), 3))
        E = list(combinations(range(j), 2))
        for a, b in E:
            S = np.repeat(S, 2, axis=0)
            S = np.c_[S, np.tile(np.array([-1, 1], dtype=np.int8), len(S) // 2)]
            for i in range(a):
                u = S[:, T.index((i, a, b))]
                v = S[:, len(T) + E.index((i, a))]
                w = S[:, len(T) + E.index((i, b))]
                x = S[:, -1]
                S = S[((u != v) * 1 + (v != w) + (w != x)) <= 1]
        t = T + [(a, b, j) for a, b in E]
        S = S[:, np.argsort([i * 100 + k * 10 + l for i, k, l in t])].copy(order="C")
        print(j + 1, len(S))
    return S


def matrix(n, s):
    E, T, D, B = basis(n)
    N = len(T)
    signs = np.r_[np.ones(comb(n - 1, 2), dtype=np.int32), s]
    M = np.c_[
        -(signs[:, None, None] * D).reshape(N * 3, -1),
        np.repeat(np.eye(N, dtype=np.int32), 3, axis=0),
    ]
    return M, B.ravel()


goals = {4: 3, 5: 6, 6: 12, 7: 20, 8: 30}


@lru_cache(None)
def arr(n):
    E, T, D, B = basis(n)
    N = len(T)
    return (
        np.c_[-D.reshape(N * 3, -1), np.repeat(np.eye(N, dtype=np.int32), 3, axis=0)],
        B.ravel(),
        np.r_[np.zeros(len(E)), -np.ones(N)],
        [(None, None)] * len(E) + [(0, None)] * N,
    )


def one(u):
    """Obtain a certified upper bound for one orientation table, n <= 8."""
    n, s = u
    M, b, c, bnds = arr(n)
    Mt = M.copy()
    Mt[3 * comb(n - 1, 2) :, : comb(n, 2)] *= s.repeat(3)[:, None]
    r = linprog(c, Mt, b, bounds=bnds, method="highs-ds")
    assert r.success
    w = -r.ineqlin.marginals
    goal = goals[n]
    for d in (
        10**9,
        3,
        6,
        9,
        12,
        18,
        24,
        36,
        48,
        60,
        72,
        96,
        120,
        180,
        240,
        360,
        720,
        2520,
        25200,
        252000,
        2520000,
    ):
        v = np.maximum(0, np.rint(w * d).astype(np.int64))
        if d == 10**9:
            v += 1
        if (v.reshape(-1, 3).sum(axis=1) < d).any():
            continue
        assert v.max() < 10**13
        total = v @ b - 2 * np.minimum(0, v @ Mt[:, : comb(n, 2)]).sum()
        if 3 * total <= goal * d:
            return (-r.fun, d, int(total))
    return (-r.fun, 0, 0)


def allsigns(t):
    # make m+1 signs by extending last point
    m = 7
    T = list(combinations(range(m), 3))
    E = list(combinations(range(m), 2))
    S = t
    for a, b in E:
        U = np.full(len(S), True)
        V = U.copy()
        for i in range(a):
            u = S[:, T.index((i, a, b))]
            v = S[:, len(T) + E.index((i, a))]
            w = S[:, len(T) + E.index((i, b))]
            ch = (u != v) * 1 + (v != w)
            U &= (ch + (w != -1)) <= 1
            V &= (ch + (w != 1)) <= 1
        S = np.r_[
            np.c_[S[U], np.full(U.sum(), -1, np.int8)],
            np.c_[S[V], np.full(V.sum(), 1, np.int8)],
        ]
    tt = T + [(a, b, m) for a, b in E]
    return S[:, np.argsort([i * 100 + k * 10 + l for i, k, l in tt])].copy(order="C")


def total(S, lookup, score):
    """Sum the nine bounds after deleting one point in all ways."""
    t = list(combinations(range(8), 3))
    ans = np.zeros(len(S), dtype=np.int64)

    def add(a):
        key = (a > 0) @ pw
        p = np.searchsorted(lookup, key)
        assert np.all(lookup[p] == key)
        ans[:] += score[p]

    for i in range(8):
        add(S[:, [j for j, u in enumerate(t) if i not in u]])
    # delete anchor
    rank = np.zeros((len(S), 7), dtype=int)
    for j, (a, b, c) in enumerate(t[:21]):
        assert a == 0
        rank[:, b - 1] += S[:, j] < 0
        rank[:, c - 1] += S[:, j] > 0
    assert (np.sort(rank) == np.arange(7)).all()
    P = np.argsort(rank) + 1
    table = np.zeros((8, 8, 8), int)
    sig = table.copy()
    for j, (a, b, c) in enumerate(t):
        for x, y, z in ((a, b, c), (b, c, a), (c, a, b)):
            table[x, y, z] = table[x, z, y] = j
            sig[x, y, z] = 1
            sig[x, z, y] = -1
    a, b, c = P[:, list(combinations(range(7), 3))].transpose(2, 0, 1)
    add(sig[a, b, c] * S[np.arange(len(P))[:, None], table[a, b, c]])
    return ans


pw = 1 << np.arange(35, dtype=np.int64)


def solve9(s):
    n = 9
    M, b, c, bnds = arr(n)
    Mt = M.copy()
    Mt[3 * comb(n - 1, 2) :, : comb(n, 2)] *= s.repeat(3)[:, None]
    r = linprog(c, Mt, b, bounds=bnds, method="highs-ds")
    assert r.success
    w = -r.ineqlin.marginals
    d = 10**10
    v = np.maximum(0, np.rint(w * d).astype(np.int64)) + 1
    assert (v.reshape(-1, 3).sum(axis=1) >= d).all()
    assert v.max() < 10**13
    total = v @ b - 2 * np.minimum(0, v @ Mt[:, : comb(n, 2)]).sum()
    return total


def outs(s):
    A = np.zeros([9, 9, 9], int)
    for (i, j, k), b in zip(combinations(range(9), 3), [1] * 28 + list(s)):
        for x, y, z in ((i, j, k), (j, k, i), (k, i, j)):
            A[x, y, z] = b
            A[x, z, y] = -b
    pts = [0]
    while True:
        (k,) = np.flatnonzero(A[pts[-1]].sum(axis=1) == 7)
        if k == 0:
            break
        pts.append(int(k))
    ins = [i for i in range(9) if i not in pts]
    return pts, ins, A


def alls(S):
    """Identify equivalent sign tables by hull order and interior permutations."""
    out = {}
    for i, s in enumerate(S):
        pts, ins, A = outs(s)
        # fix pt0, allow hull rotation and reflections and interior permutations
        a, b, c = np.array(list(combinations(range(9), 3))).T
        L = len(pts)
        ss = []
        for eps in [1, -1]:
            for j in range(len(pts)):
                ps = [pts[(eps * h + j) % L] for h in range(L)]
                for perm in itertools.permutations(ins):
                    q = np.array(ps + list(perm))
                    ss.append(eps * A[q[a], q[b], q[c]])
        ss = np.array(ss)
        key = max(map(tuple, ss))
        if key not in out:
            out[key] = []
        out[key].append(i)
    return list(out.values())


E, T, D, B = basis(9)


def st(i):
    return np.load("reps.npy")[i]


ai = np.array([E.index(tuple(v for v in z if v != x)) for z in T for x in z])
ti = np.repeat(np.arange(84), 3)
D0 = np.c_[np.eye(36)[ai], -np.eye(84)[ti]]


def load(i):
    s = st(i)
    M, b = matrix(9, s)
    return -M[:, :36].astype(float), b


class fastlp:
    def __init__(self, M, b, c, cut=None):
        self.h = h = hp.Highs()
        h.setOptionValue("output_flag", False)
        h.setOptionValue("threads", 1)
        h.setOptionValue("presolve", "off")
        h.setOptionValue("primal_feasibility_tolerance", 1e-8)
        h.setOptionValue("dual_feasibility_tolerance", 1e-8)
        x = np.full(len(c), hp.kHighsInf)
        h.addCols(len(c), c, -x, x, 0, [], [], [])
        self.ix = np.arange(len(c), dtype="i")
        self.extend(M, b)
        self.n = len(c)

    def extend(self, M, b):
        m = csr_matrix(M)
        self.h.addRows(
            len(b),
            np.full(len(b), -hp.kHighsInf),
            b,
            m.nnz,
            m.indptr,
            m.indices,
            m.data,
        )

    def solve(self, c=None):
        h = self.h
        if c is not None:
            h.changeColsCost(len(c), self.ix[: len(c)], c)
        h.run()
        if int(h.getModelStatus()) != 7:
            return None
        return h.getObjectiveValue()


pi = arb.pi()
S = 1 << 38
D = 1 << 43
R = 1 << 19
GOAL = 14067792 * S // 10**6


def down(x):
    return int((x * S).lower().floor().unique_fmpz())


def up(x):
    return -down(-x)


def af(t):
    return (t * pi).sin().log()


def afd(t):
    return pi * (t * pi).cos() / (t * pi).sin()


def rows(Q, A, B, nts=3):
    """Construct dyadic outer approximations to log sin on the current intervals."""
    l, h = Q.T
    eligible = (1000 * l >= R) & (1000 * (R - h) >= R) & (h > l)
    skip = ~eligible.reshape(-1, 3).any(axis=1).repeat(3)
    # graph of angle bounds with valid secants
    graph = np.zeros((36, 36), int)
    for e, k in zip(ai.reshape(-1, 3), eligible.reshape(-1, 3)):
        for i, j in combinations(e[k], 2):
            graph[i, j] = graph[j, i] = 1
    from scipy.sparse.csgraph import shortest_path

    assert shortest_path(graph).max() <= 3
    idx = []
    coef = []
    rhs = []
    sg = []
    for k, (u, v) in enumerate(Q.tolist()):
        if skip[k]:
            continue
        a = arb(u) / R
        b = arb(v) / R
        if eligible[k]:
            g = (af(b) - af(a)) / (b - a)
            idx.append(k)
            coef.append(down(g))
            rhs.append(down(af(a) - g * a))
            sg.append(-1)
        for t in range(nts):
            x = a + (b - a) * (2 * t + 1) / (2 * nts)
            if x < arb(1) / 1000:
                x = arb(1) / 1000
            if x > arb(999) / 1000:
                x = arb(999) / 1000
            g = afd(x)
            idx.append(k)
            coef.append(down(g))
            rhs.append(up(af(x) - x * g) + 2)
            sg.append(1)
    idx = np.array(idx)
    coef = np.array(coef)
    rhs = np.array(rhs)
    sg = np.array(sg)
    M = np.c_[
        -coef[:, None] * A[idx],
        (S * D0[idx]).astype(np.int64),
        np.zeros((len(idx), 84), np.int64),
    ]
    return M * sg[:, None], (rhs + coef * B[idx]) * sg


class verify:
    """Prove dual bounds using arbitrary-precision integer residuals."""

    def __init__(self, M, b, c, box):
        self.h = fastlp(M / S, b / S, c)
        self.h.h.setOptionValue("primal_feasibility_tolerance", 1e-9)
        self.h.h.setOptionValue("dual_feasibility_tolerance", 1e-9)
        self.box = box.tolist()
        self.data = []
        self.add(M, b)

    def add(self, M, b):
        m = csr_matrix(M)
        u = m.indices.tolist()
        v = m.data.tolist()
        i = m.indptr.tolist()
        assert np.issubdtype(M.dtype, np.integer) and np.issubdtype(b.dtype, np.integer)
        self.data.extend(
            [(p, list(zip(u[j:k], v[j:k]))) for p, j, k in zip(b.tolist(), i, i[1:])]
        )

    def solve(self, c):
        # lower bound c.x from Mx <= b, v>=0 via +vMx-vb
        z = self.h.solve(c)
        if z is None:
            status, ok, a = self.h.h.getDualRay()
            assert ok
            c = c * 0
        else:
            a = self.h.h.getSolution().row_dual
        assert len(a) == len(self.data)
        r = [int(v) * D * S for v in c.tolist()]
        t = 0
        for w, (p, L) in zip(a, self.data):
            if w >= 0:
                continue
            d = round(-w * D)
            t -= p * d
            for j, x in L:
                r[j] += x * d
        t -= sum(abs(x) * k for x, k in zip(r, self.box))
        if z is None:
            assert t > 0, t / (D * S)
            return None
        assert (z - t / (D * S)) < 1.0e-4, (z, t / (D * S))
        return t


def problem(A, B, Q, nts=3):
    n = 36 if Q is None else 156
    c = np.r_[np.zeros(n, np.int64), -np.ones(84, np.int64)]
    M0 = np.c_[-A, np.zeros((252, n - 36), np.int64)]
    G = np.c_[M0, np.eye(84, dtype=np.int64)[ti]] * S
    y = S * B
    box = np.r_[
        [2] * 36, ([18] * 36 + [24] * 84) if n > 36 else np.empty(0, np.int64), [1] * 84
    ]
    if Q is None:
        G = np.vstack(
            [G, np.c_[np.zeros((84, 36), np.int64), -np.eye(84, dtype=np.int64)] * S]
        )
        y = np.r_[y, np.zeros(84, np.int64)]
    else:
        M, b = rows(Q, A, B, nts)
        l, h = Q.T
        H = np.c_[M0, np.zeros((252, 84), np.int64)] * S
        G = np.vstack([G, M, H, -H])
        y = np.r_[y, b, B * S - l * (S // R), h * (S // R) - B * S]
    return G, y, c, box


def cycle(i, j, Q, nts=3):
    """Exclude a class or tighten the interval for each of its 252 angles."""
    A, B = [x.astype(np.int64) for x in load(i)]
    G, y, c, box = problem(A, B, Q, nts)
    h = verify(G, y, c, box)
    t = h.solve(c)
    if t is None:
        return -1, None
    if t > -D * GOAL:
        return -t / (D * S), None
    h.h.extend(c[None, :], np.array([-GOAL / S]))
    h.add(c[None, :] * S, np.array([-GOAL], np.int64))
    z = np.zeros((252, 2), np.int64)
    d = np.zeros(len(c), np.int64)
    for k, a in enumerate(A):
        for v in [1, -1]:
            d[:36] = a * v
            u = h.solve(d)
            if u is None:
                return -1, None
            r = (u * R) // (D * S)
            z[k, int(v < 0)] = r * v + int(B[k]) * R
    z = np.maximum(0, np.minimum(R, z))
    if Q is not None:
        z[:, 0] = np.maximum(z[:, 0], Q[:, 0])
        z[:, 1] = np.minimum(z[:, 1], Q[:, 1])
    assert np.all(z[:, 0] <= z[:, 1])
    return -t / (D * S), z


def verifyall(i, start=0, stop=15):
    t0 = time.perf_counter()
    Q = None if start == 0 else np.load("bounds/%d_%d.npy" % (i, start - 1))
    for j in range(start, stop):
        v, Q = cycle(i, j, Q)
        if Q is not None:
            np.save("bounds/%d_%d.npy" % (i, j), Q)
        print(
            "CLASS",
            i,
            j,
            v,
            ("OUT" if Q is None else np.ptp(Q, axis=1).max() / R),
            round(time.perf_counter() - t0, 1),
            flush=True,
        )
        if Q is None:
            return (i, j)
        if np.ptp(Q, axis=1).max() / R < 0.001:
            return (i, -j)
    raise ValueError(i)


def star():
    """Check the proposed extremiser, including exact equality of shortest sides."""
    u = Symbol("u")
    psi = cyclotomic_poly(42, u)

    def equal(x, y):
        return rem(x - y, psi, u) == 0

    def zeta(k):
        return u ** (k % 42)

    pol = [zeta(6 * i) for i in range(7)] + [
        zeta(6) + zeta(7) * (zeta(12) - zeta(6)),
        zeta(-6) + zeta(-7) * (zeta(-12) - zeta(-6)),
    ]
    ix = [8, 0, 1, 2, 3, 6, 7, 4, 5]
    pol = [pol[i] for i in np.argsort(ix)]

    def bra(u0):
        return sum(coeff * zeta(-ex) for (ex,), coeff in Poly(u0, u).terms())

    def cis(t):
        s, c = (pi * t / 21).sin_cos()
        return acb(c, s)

    w = [cis(6 * i) for i in range(7)] + [
        cis(6) + cis(7) * (cis(12) - cis(6)),
        cis(-6) + cis(-7) * (cis(-12) - cis(-6)),
    ]
    w = [w[i] for i in np.argsort(ix)]
    class76 = st(76)
    ori = []
    for a, b, c in T:
        v = ((w[b] - w[a]).conjugate() * (w[c] - w[a])).imag
        assert v > 0 or v < 0
        ori.append(1 if v > 0 else -1)
    assert np.array_equal(ori[:28], [1] * 28) and np.array_equal(ori[28:], class76)
    dp = []
    dd = []
    for i, j in E:
        e = pol[j] - pol[i]
        dp.append(rem(e * bra(e), psi, u))
        dd.append(abs(w[i] - w[j]) ** 2)
    mask = []
    p = []
    summ = 0
    for x in ai.reshape(-1, 3):
        t = min(x, key=lambda e: float(dd[e]))
        a, b, c = map(dd.__getitem__, x)
        for i in x:
            if equal(dp[i], dp[t]):
                mask.append(True)
            else:
                assert dd[t] < dd[i]
                mask.append(False)
            y = ((b + c - a) / (2 * (b * c).sqrt())).acos() / pi
            p.append(y)
            if i == t:
                summ += y
            a, b, c = b, c, a
    print(
        "sum",
        summ,
        "mean",
        summ * 180 / 84,
        "active",
        sum(mask),
        "min",
        min(p, key=float),
    )
    assert min(p, key=float) > arb(23) / 1000 and max(p, key=float) < arb(977) / 1000
    assert sum(mask) == 110
    assert summ > arb(14067792) / 10**6
    w0 = pi / 42
    d = 2 * w0.sin()
    beta = (d * (30 * w0).sin() / (1 - d * (30 * w0).cos())).atan()
    assert abs(summ - 14 - 2 * beta / pi) < arb("1e-30")
    return np.array(mask), p


def test(outlast=8):
    mask, P = star()
    A, B = [x.astype(np.int64) for x in load(76)]
    delta = arb(1) / 1000
    gg = np.array([down(afd(p)) for p in P])
    cc = np.array(
        [
            up(
                pi**2
                * delta
                / 2
                / (((p + delta) * pi).sin().min(((p - delta) * pi).sin())) ** 2
            )
            + 2
            for p in P
        ]
    )
    H = np.c_[
        -gg[:, None] * A, (D0 * S).astype(np.int64), np.zeros((252, 84), np.int64)
    ]
    M0 = np.c_[
        -A[mask],
        np.zeros((mask.sum(), 120), np.int64),
        np.eye(84, dtype=np.int64)[ti[mask]],
    ]
    c = np.r_[np.zeros(156, np.int64), -np.ones(84, np.int64)]
    M = np.vstack([M0 * S, H, -H, c * S])
    # l-t = f' dx + remainder (negative)
    y = np.r_[np.zeros(mask.sum(), np.int64), np.full(252, 2), cc, 0]
    box = np.array([2] * 36 + [180] * 36 + [230] * 84 + [1] * 84)
    h = verify(M, y, c, box)
    mx = 0
    for i in range(252):
        obj = np.zeros(240, np.int64)
        for v in (-1, 1):
            obj[:36] = v * A[i]
            lo = h.solve(obj)
            assert -4 * lo < D * S
            mx = max(-lo / (S * D), mx)
    print("verified local", mx)
    assert mx < 0.25
    if outlast:
        Q = np.load("bounds/76_%d.npy" % outlast)
        dis = max(
            (abs(arb(int(t)) / R - p) for p, row in zip(P, Q) for t in row), key=float
        )
        print("worst distance from star", dis)
        assert dis < arb(47) / 1000000


def generate(pool):
    for n in range(4, 9):
        s = signs(n - 1)
        out = pool.map(one, ((n, r) for r in s), chunksize=32)
        print("verified", n, len(out), Counter(d for _, d, b in out), flush=True)
        assert all(d > 0 for _, d, b in out)
        if n >= 6:
            check_unique(n, s[[3 * int(t) == goals[n] * int(d) for _, d, t in out]])
    C = s
    den = np.array([d for _, d, x in out], dtype=np.int64)
    scale = 3000000000
    assert (scale % den == 0).all()
    score = np.array([x for _, d, x in out], np.int64) * (scale // den)
    codes = (C > 0) @ pw
    p = np.argsort(codes)
    all9 = []
    tot = 0
    for head in range(0, len(C), 650):
        S = allsigns(C[head : head + 650])
        vs = total(S, codes[p], score[p]).astype(np.int64)
        tot += len(S)
        all9.append(S[vs >= 6 * 14067690 * 3000])
    S = np.vstack(all9)
    print("sign patterns", tot, "after 8-subsets", len(S), flush=True)
    # All nine-point classes above cutoff after reflection
    t = list(combinations(range(8), 3))
    r = S[:, [t.index((7 - k, 7 - j, 7 - i)) for i, j, k in t]]

    def keys(F):
        return np.sort(np.ascontiguousarray(F).view("V56").reshape(-1))

    assert np.array_equal(keys(S), keys(r))
    xi = np.where(S != r, np.arange(56), 56).min(axis=1)
    S = S[np.logical_or(xi == 56, S[np.arange(len(S)), xi % 56] < 0)]
    out = np.array(pool.map(solve9, S, chunksize=32))
    print("after reflection", len(S), flush=True)
    S = S[out >= 140676900000]
    C = alls(S)
    print("above cutoff", len(S), "classes", len(C), flush=True)
    assert len(C) == 77
    np.save("reps.npy", S[[c[0] for c in C]])
    np.save("passed.npy", S)


def small():
    with tempfile.TemporaryDirectory() as tmp:
        os.chdir(tmp)
        Path("bounds").mkdir()
        with Pool(6) as pool:
            generate(pool)
            ids = [76, 62, 47, 50, 65, 70, 75, 56, 49, 48]
            res = pool.map(
                verifyall, ids + [i for i in range(77) if i not in ids], chunksize=1
            )
        print("eliminations", Counter(j for i, j in res), flush=True)
        assert [(i, j) for i, j in res if j <= 0] == [(76, -8)]
        test(8)
        print("CERTIFIED", flush=True)


def check_unique(n, S):
    """Certify directions at equality and compare with a centred polygon."""
    E, T, D, B = basis(n)
    reps = []
    mx = 0
    seen = set()
    for ix, s in enumerate(S):
        M, b = matrix(n, s)
        C = np.r_[np.zeros(len(E)), -np.ones(len(T))].astype("i")
        G = np.vstack(
            [
                M,
                C * 3,
                np.c_[np.zeros((len(T), len(E)), "i"), -np.eye(len(T), dtype="i")],
            ]
        )
        rhs = np.r_[b, -goals[n], np.zeros(len(T), dtype="i")]
        dr = []
        for e in range(len(E)):
            a = C * 0
            a[e] = 1
            a[0] -= 1
            dl = []
            for u in [1, -1]:
                z = linprog(u * a, G, rhs, bounds=(None, None), method="highs-ds")
                assert z.success
                v = [F(-x).limit_denominator(10**6) for x in z.ineqlin.marginals]
                assert min(v) >= 0 and (v @ G == -u * a).all()
                mx = max(mx, max(x.denominator for x in v))
                dl.append((v @ rhs) * -u)
            assert dl[0] == dl[1]
            dr.append(dl[0] * 2 * (n - 1))
        assert all(d.denominator == 1 for d in dr)
        rep = tuple(map(int, dr))
        seen.add(rep)

        # Compare the directed edges modulo a full turn, using pi/(2m) units.
        m = n - 1
        found = False
        for center in range(2, n - 1):

            def ray(i, j):
                a = i - int(i > center)
                b = j - int(j > center)
                if i == center:
                    return 4 * b
                if j == center:
                    return 4 * a + 2 * m
                return m + 2 * (a + b)

            if all(
                (ray(i, j) - ray(0, 1) - d) % (4 * m) == 0 for (i, j), d in zip(E, rep)
            ):
                found = True
        assert found
    print("direction tables", n, len(S), len(seen), "max denominator", mx, flush=True)
    assert (len(S), len(seen)) == {6: (1, 1), 7: (8, 2), 8: (1, 1)}[n]


# Numerical lower bound. Every direction is rounded with a certified error.
@njit(cache=True)
def Sums(Theta, i, j, k, M, R):
    s = 0
    h = 2 * R // M
    for u in range(M):
        a = Theta[i, j, u]
        for v in range(M):
            b = Theta[i, k, v]
            c = (Theta[j, k, v - u] + u * h) % R
            t = abs(a - b)
            f = abs(b - c)
            g = abs(c - a)
            s += min(t, R - t, f, R - f, g, R - g)
    return s


@njit(parallel=True, cache=True)
def getall(tab, idx, m, R):
    ret = np.zeros(len(idx), np.int64)
    for a in prange(len(idx)):
        i, j, k = idx[a]
        ret[a] = Sums(tab, i, j, k, m, R)
    return ret


def cert2(r, w, M=1024, R=2**32):
    n = len(r)
    Tab = np.zeros([n, n, M], np.int64)
    assert 2 * R % M == 0
    for u in range(1, M):
        if 2 * u == M:
            continue
        s, c = (2 * pi * u / M).sin_cos()
        for i, x in enumerate(r):
            for j in range(i, n):
                y = r[j]
                a1 = R * arb.atan2(y * s, y * c - x) / pi
                a = (a1 + arb(1) / 2).floor().unique_fmpz()
                assert a is not None, (i, j, u, a1)
                a = int(a)
                assert abs(a1 - a) < arb(1) / 2
                Tab[i, j, u] = a % R
    total = 0
    set_num_threads(min(7, config.NUMBA_NUM_THREADS))
    idx = np.array(list(combinations_with_replacement(range(n), 3)), np.int64)
    a = getall(Tab, idx, M, R)
    for (i, j, k), sval in zip(idx, a):
        cnt = 1 if i == k else 3 if i == j or j == k else 6
        total += cnt * w[i] * w[j] * w[k] * int(sval)
    den = sum(w) ** 3 * M * M
    print(
        "cert",
        r,
        w,
        M,
        R,
        sum(w),
        total,
        den,
        180 * total / (den * R),
        180 * (total - den) / (den * R),
        flush=True,
    )
    assert total == 562185295523830804622861892
    assert 180 * (total - den) * 100000 > 2245596 * den * R
    return total


def lower():
    cert2(
        [
            10000,
            9962,
            9912,
            9852,
            9776,
            9695,
            9615,
            9526,
            9419,
            9299,
            9175,
            9046,
            8910,
            8766,
            8610,
            8432,
            8252,
            8088,
            7930,
            7778,
            7630,
            7469,
            7291,
            7108,
            6922,
            6735,
            6552,
            6371,
            6187,
            6001,
            5809,
            5609,
            5406,
            5201,
            4989,
            4764,
            4529,
            4289,
            4043,
            3802,
            3568,
            3331,
            3088,
            2842,
            2597,
            2347,
            2088,
            1819,
            1552,
            1288,
            1017,
            737,
            448,
            152,
        ],
        [
            740,
            487,
            358,
            344,
            330,
            251,
            216,
            238,
            249,
            243,
            231,
            216,
            216,
            217,
            232,
            234,
            212,
            190,
            175,
            162,
            163,
            176,
            180,
            179,
            177,
            169,
            164,
            160,
            159,
            159,
            163,
            165,
            165,
            167,
            167,
            156,
            152,
            148,
            142,
            131,
            123,
            120,
            116,
            109,
            103,
            97,
            92,
            85,
            76,
            69,
            63,
            58,
            54,
            54,
        ],
    )


# Interpolation proof of the upper bound.
p = [
    (1, 10, 7567),
    (1, 28, 230),
    (1, 48, 495),
    (2, 10, 1538),
    (2, 11, 2296),
    (2, 13, 2766),
    (2, 15, 1450),
    (2, 16, 358),
    (2, 26, 98),
    (2, 28, 1093),
    (2, 30, 1201),
    (2, 48, 590),
    (2, 50, 529),
    (2, 64, 285),
    (2, 88, 212),
    (2, 116, 71),
    (3, -1, 68522),
    (3, 6, 2144),
    (3, 7, 7608),
    (3, 48, 213),
    (4, -1, 1474),
    (4, 1, 47141),
    (4, 3, 13999),
    (4, 4, 5163),
    (4, 5, 2372),
    (4, 6, 3390),
    (5, -1, 2170),
    (5, 4, 12432),
    (6, 1, 561),
    (6, 26, 402),
    (6, 42, 43),
    (6, 44, 266),
    (7, 20, 889),
    (8, 13, 397),
    (8, 14, 788),
    (8, 15, 973),
    (8, 16, 850),
    (8, 18, 635),
    (8, 20, 1260),
    (8, 22, 651),
    (8, 80, 109),
    (8, 84, 104),
    (8, 100, 138),
    (9, 9, 1094),
    (9, 11, 1749),
    (9, 13, 219),
    (9, 16, 1440),
    (9, 18, 1298),
    (10, 1, 768),
    (10, 3, 278),
    (10, 15, 913),
    (10, 16, 153),
    (10, 17, 343),
    (11, -1, 433),
    (12, 0, 427),
    (12, 1, 104),
    (12, 36, 257),
    (12, 38, 404),
    (12, 56, 192),
    (12, 76, 156),
    (13, 34, 201),
    (14, 24, 826),
    (14, 26, 205),
    (14, 30, 541),
    (14, 32, 557),
    (15, 19, 339),
    (15, 24, 361),
    (15, 28, 824),
    (16, 0, 546),
    (16, 1, 147),
    (16, 19, 408),
    (16, 20, 166),
    (16, 24, 762),
    (17, 0, 698),
    (17, 52, 172),
    (18, 0, 959),
    (18, 2, 463),
    (19, -1, 361),
    (19, 4, 429),
    (19, 38, 176),
    (20, 0, 925),
    (20, 34, 153),
    (20, 40, 247),
    (21, 0, 419),
    (21, 36, 409),
    (22, -1, 184),
    (22, 28, 204),
    (22, 32, 222),
    (24, 52, 254),
    (25, 48, 125),
    (25, 52, 222),
    (26, 44, 252),
    (26, 48, 426),
    (27, 38, 194),
    (27, 40, 231),
    (27, 46, 214),
    (27, 48, 187),
    (28, 40, 188),
    (28, 42, 66),
    (31, 4, 247),
    (32, 0, 166),
    (32, 52, 293),
    (32, 88, 62),
    (33, 56, 162),
    (33, 84, 136),
    (35, 76, 58),
    (36, 72, 125),
    (37, 64, 98),
    (37, 68, 148),
    (37, 76, 222),
    (38, 60, 207),
    (38, 64, 297),
    (38, 72, 243),
    (39, 52, 196),
    (39, 60, 280),
    (39, 68, 174),
    (40, 40, 150),
    (40, 44, 72),
    (40, 52, 142),
    (43, 72, 89),
    (43, 76, 148),
    (43, 84, 151),
    (44, 68, 179),
    (44, 72, 108),
    (44, 76, 132),
    (44, 80, 128),
    (45, 52, 119),
    (45, 64, 171),
    (45, 72, 156),
    (46, 100, 131),
    (46, 108, 161),
    (48, 100, 108),
    (49, 84, 162),
    (49, 92, 161),
    (50, 76, 192),
    (50, 84, 131),
    (51, 68, 88),
    (51, 76, 79),
    (51, 116, 112),
    (52, 36, 147),
    (52, 108, 67),
    (54, 100, 150),
    (55, 92, 98),
    (56, 92, 108),
    (57, 92, 104),
]
ctx.prec = 224
UPPER_PI = arb.pi()
UPPER_GRID = 2**13
H = 25000
cap = arb("23.25")
L = 180 / UPPER_PI
N = 10000
K = max(k for k, j, n in p)
J = max(j for k, j, n in p)
dry = [(k, n) for k, j, n in p if j < 0]
wet = [(k, j, n) for k, j, n in p if j >= 0]


def Cs(x, n):
    out = [arb(1), x]
    y = 2 * x
    for i in range(n - 1):
        out.append(y * out[-1] - out[-2])
    return out


def term(A, v):
    B = Cs((v / 2).cos(), J)
    return sum(A[k] * B[j] * n for k, j, n in wet) * (-(v * v) / 8).exp() + sum(
        A[k] * n for k, n in dry
    )


@lru_cache(None)
def yvals(iy):
    y = UPPER_PI * (1 + arb(2) * iy / UPPER_GRID) / 3
    s, c = y.sin_cos()
    return s, c, Cs(c, K)


@lru_cache(None)
def xvals(ix):
    x = arb(2) * ix / UPPER_GRID
    return x, (-x).exp()


@lru_cache(None)
def val(ix, iy):
    x, q = xvals(ix)
    s, c, C = yvals(iy)
    re = 1 - q * c
    m = 1 + q * q - 2 * q * c
    r = m.sqrt()
    u = m.log() / 2
    a = (q * s / re).atan()
    A = Cs(re / r, K)
    B = Cs((q - c) / r, K)
    return (a * L + (term(A, u) + term(B, x + u) + term(C, x)) / N).upper()


def part(idx):
    ctx.prec = 224
    ix = (idx % 32) * (UPPER_GRID // 8)
    iy = (idx // 32) * (UPPER_GRID // 8)
    stack = [(ix, iy, UPPER_GRID // 8)]
    count = 0
    best = arb(0)
    mval = arb(0)
    rec = [0] * 14
    while stack:
        ix, iy, r = stack.pop()
        count += 1
        ub = max(val(ix, iy), val(ix + r, iy), val(ix, iy + r), val(ix + r, iy + r))
        if ub > best:
            best = ub
        bound = ub + H * (1 + (UPPER_PI / 3) ** 2) / 2 * (arb(r) / UPPER_GRID) ** 2
        if bound < cap:
            if bound > mval:
                mval = bound
            rec[14 - r.bit_length()] += 1
            continue
        if r == 1 or ub > cap:
            print("FAIL", ix, iy, r, ub, bound)
            raise ValueError("missing")
        u = r // 2
        stack.extend((ix + i, iy + j, u) for i in (u, 0) for j in (u, 0))
    n = val.cache_info().misses
    val.cache_clear()
    assert mval < arb(232499999) / 10000000
    return count, float(best), float(mval), rec, n


def upper():
    ctx.prec = 224
    start = time.time()

    h = (
        60
        + sum(
            n * (6 * (k * k + (max(j, 0) / 2) ** 2 + 1) + 2 * k + max(j, 0) + 2)
            for k, j, n in p
        )
        / N
    )
    print(
        h,
        "total",
        sum(n for k, j, n in p),
        "tail",
        sum(n * k for k, j, n in p if j < 0),
        sum(n for k, j, n in p if j < 0 and k % 2 == 0),
    )
    assert h < H
    assert len(p) == 145 and sum(n for k, j, n in p) == 226822
    assert sum(n * k for k, j, n in p if j < 0) == 237982
    assert sum(n for k, j, n in p if j < 0 and k % 2 == 0) == 1658
    rec = np.zeros(14, int)
    best = bnd = 0
    count = ev = 0
    with Pool(7) as pool:
        idxs = list(np.random.default_rng(50).permutation(256).tolist())
        for i, (j, u, v, r, n) in enumerate(pool.imap_unordered(part, idxs)):
            best = max(best, u)
            bnd = max(bnd, v)
            rec += r
            count += j
            ev += n
            if i % 10 == 9:
                print(
                    "run",
                    i + 1,
                    count,
                    ev,
                    best,
                    bnd,
                    rec,
                    round(time.time() - start, 3),
                    flush=True,
                )
    assert list(rec[7:12]) == [2588, 99852, 459328, 544259, 197876]
    print("OK", count, ev, best, bnd, rec, time.time() - start)


ctx.prec = 150
if __name__ == "__main__":
    job = sys.argv[1] if len(sys.argv) > 1 else "all"
    if job not in ("small", "lower", "upper", "all"):
        raise SystemExit(__doc__)
    if job in ("small", "all"):
        here = os.getcwd()
        try:
            small()
        finally:
            os.chdir(here)
    if job in ("upper", "all"):
        upper()
    if job in ("lower", "all"):
        lower()
    print("All requested checks passed.")
