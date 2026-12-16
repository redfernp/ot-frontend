"""Margin-free market targets and grid marginals."""
import numpy as np


def consensus(group, names):
    """Average decimal prices over complete books, then remove the margin."""
    if not isinstance(group, dict) or not all(isinstance(group.get(k), dict) for k in names):
        return None, 0
    quotes = []
    for book in sorted(set.intersection(*(set(group[k]) for k in names))):
        try:
            row = [float(group[k][book]) for k in names]
        except (ValueError, TypeError):
            continue
        if all(np.isfinite(v) and v > 1 for v in row):
            quotes.append(row)
    if not quotes:
        return None, 0
    implied = 1 / np.mean(quotes, axis=0)
    return implied / implied.sum(), len(quotes)


def result(grid):
    return np.array([np.tril(grid, -1).sum(), grid.trace(), np.triu(grid, 1).sum()])
