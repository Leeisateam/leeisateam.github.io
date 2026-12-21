#!/usr/bin/env python3
"""Reproduce the finite Bayesian optimum for three students.

Requires NumPy. Run: python verify.py
Each Gauss–Legendre axis integrates polynomials of degree <= 2*order-1.
The integrands have degree <= questions in each of three variables.
"""
import os
# Bound BLAS parallelism by default; override externally if desired.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")
os.environ.setdefault("OMP_NUM_THREADS", "2")

import argparse
from math import comb
import numpy as np
from numpy.polynomial.legendre import leggauss


def score(questions=100, order=None):
    """Numerical evaluation of the exact multinomial integral formula."""
    if questions < 1:
        raise ValueError("questions must be positive")
    if order is None:
        order = (questions + 2) // 2
    x, w = leggauss(order)
    x, w = (x + 1) / 2, w / 2
    a, b, c = np.meshgrid(x, x, x, indexing="ij")
    weights = np.einsum("i,j,k->ijk", w, w, w).ravel()
    ab, ac, bc = a*b, a*c, b*c
    q = np.array([
        (1 + ab + ac + bc)/4,
        (1 - ab - ac + bc)/4,
        (1 - ab + ac - bc)/4,
        (1 + ab - ac - bc)/4,
    ]).reshape(4, -1)
    # P(majority correct, pattern 1) - P(dissenter correct, pattern 1).
    d = ((-a + b + c - a*b*c)/4).ravel()

    m = questions - 1
    # Store powers. For fixed t=k0+k1, a matrix product evaluates every
    # split k0+k1=t and k2+k3=m-t, including multinomial coefficients.
    powers = np.empty((4, m+1, q.shape[1]), dtype=float)
    powers[:, 0, :] = 1
    for k in range(1, m+1):
        powers[:, k, :] = powers[:, k-1, :] * q

    correction = 0.0
    for t in range(m+1):
        s = m-t
        left = powers[0, :t+1] * powers[1, t::-1]
        right = powers[2, :s+1] * powers[3, s::-1]
        left *= np.array([comb(t, j) for j in range(t+1)], dtype=float)[:, None]
        right *= np.array([comb(s, j) for j in range(s+1)], dtype=float)[:, None]
        right *= (weights*d)[None, :]
        integrals = (left @ right.T) * float(comb(m, t))
        correction += np.maximum(-integrals, 0).sum()

    return questions * (27/32 + 3*correction)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--questions", type=int, default=100)
    parser.add_argument("--order", type=int, nargs="+", default=None)
    args = parser.parse_args()
    assert abs(score(1) - 27/32) < 1e-14
    orders = args.order or [(args.questions + 2)//2]
    for order in orders:
        value = score(args.questions, order)
        print(f"N={args.questions}, quadrature order={order}: {value:.12f}", flush=True)
        if args.questions == 100 and order >= 51:
            assert abs(value - 84.8015084813) < 1e-8


if __name__ == "__main__":
    main()
