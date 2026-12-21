"""Verify The Urn Transfer Process.

Run with Python 3 for exact small cases.
Run with --large (requires numpy and scipy) for the asymptotic checks.
The numerical large-case solver is not intended to resolve very rare events.
"""
from fractions import Fraction
import argparse


def equations(n, m):
    """Return index, sparse integer entries and the two right-hand sides."""
    stop_left, stop_right = (0, m, 0), (n, 0, 1)
    states = [
        (a, b, c)
        for a in range(n + 1)
        for b in range(m + 1)
        for c in (0, 1)
        if (a, b, c) not in (stop_left, stop_right)
    ]
    index = {s: i for i, s in enumerate(states)}
    entries = []
    rhs = []
    for i, (a, b, c) in enumerate(states):
        if c == 0:
            options = [((a - 1, b, 1), a), ((a, b + 1, 0), m - b)]
        else:
            options = [((a, b - 1, 0), b), ((a + 1, b, 1), n - a)]
        rate = sum(w for _, w in options)
        entries.append((i, i, rate))
        rhs.append([rate, 0])
        for target, weight in options:
            if not weight:
                continue
            if target in index:
                entries.append((i, index[target], -weight))
            elif target == stop_left:
                rhs[i][1] += weight
    return index[n, m, 0], entries, rhs


def exact(n, m):
    if n == 0:
        return Fraction(0), Fraction(1)
    if m == 0:
        return Fraction(2), Fraction(0)
    j, entries, rhs = equations(n, m)
    size = len(rhs)
    # Solve both right-hand sides in one augmented matrix.
    matrix = [[Fraction(0) for _ in range(size + 2)] for _ in range(size)]
    for i, l, value in entries:
        matrix[i][l] += value
    for i, row in enumerate(rhs):
        matrix[i][-2:] = map(Fraction, row)
    for col in range(size):
        pivot = next(i for i in range(col, size) if matrix[i][col])
        matrix[col], matrix[pivot] = matrix[pivot], matrix[col]
        scale = matrix[col][col]
        matrix[col] = [x / scale for x in matrix[col]]
        for i in range(size):
            if i != col and matrix[i][col]:
                scale = matrix[i][col]
                matrix[i] = [x - scale * y for x, y in zip(matrix[i], matrix[col])]
    return tuple(matrix[j][-2:])


def numerical(n, m):
    import numpy as np
    from scipy.sparse import coo_matrix
    from scipy.sparse.linalg import spsolve

    if min(n, m) == 0:
        return tuple(map(float, exact(n, m)))
    j, entries, rhs = equations(n, m)
    rows, cols, values = zip(*entries)
    size = len(rhs)
    matrix = coo_matrix((values, (rows, cols)), shape=(size, size)).tocsc()
    return tuple(spsolve(matrix, np.asarray(rhs, dtype=float))[j])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--large", action="store_true", help="run optional SciPy checks")
    args = parser.parse_args()
    cases = {
        (0, 0): (0, 1),
        (0, 4): (0, 1),
        (3, 0): (2, 0),
        (1, 1): (5, Fraction(2, 3)),
        (1, 2): (Fraction(121, 24), Fraction(23, 24)),
        (2, 1): (Fraction(57, 8), Fraction(1, 8)),
        (2, 2): (Fraction(58, 5), Fraction(17, 29)),
        (1, 3): (Fraction(1667, 377), Fraction(376, 377)),
    }
    for (n, m), expected in cases.items():
        result = exact(n, m)
        assert result == expected, (n, m, result, expected)
        print(f"{n:3} {m:3}  {str(result[0]):>12}  {result[1]}")
    print("Exact checks passed.")
    if args.large:
        from math import log, exp, pi
        from scipy.integrate import quad

        for k in (80, 160, 240):
            e, p = numerical(k, k)
            e1, p1 = numerical(k + 1, k)
            print(f"k={k}: E[T]/k^2={e/k**2:.9f}, p={p:.9f}, p(k+1,k)={p1:.9f}")
        print(f"Limits: log(2)={log(2):.9f}, p0=0.5, p1={1/(1+exp(pi/4)):.9f}")
        for k in (30, 60, 100):
            e, _ = numerical(2*k, k)
            print(f"(n,m)=({2*k},{k}): E[T]/m={e/k:.9f}")
        c2 = 8*quad(lambda z: 1/(1+z-z*z)**2, 0, 1)[0]-1
        print(f"C(2)={c2:.9f}")
        for n, m in ((3, 100), (3, 500), (100, 3), (500, 3)):
            e, _ = numerical(n, m)
            print(f"(n,m)=({n},{m}): E[T]={e:.9f}")


if __name__ == "__main__":
    main()
