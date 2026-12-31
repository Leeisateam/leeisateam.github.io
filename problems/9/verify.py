#!/usr/bin/env python3
"""Check Crossing Lanes on square boards of sides 2 through 9.

Use Python 3, numpy, cffi, setuptools, and GCC with OpenMP on 64-bit Linux.
Run in a writable directory so that CFFI can cache its numerical kernel.
Plan for 10 GiB of available memory for the large computations. The optional
--case small check uses much less. No game database or external files are needed.

Use --table for the full searches through side 8 (about 3 GiB available).
Run without arguments for the 9 x 9 opening proof. Use --reply 12221
to find a winning Red move after Blue 1, Red 2, Blue 2, Red 2, Blue 1.
This recomputes only the part of the proof at or beyond that position.

A state is (a,b,turn). a[i] is the distance traveled in Blue lane i, b[j]
the distance traveled in Red lane j. Indices in the mathematics start at 1.
In the restricted game the bit is 1 if the player to move loses. A collision
gets bit 0. Write S for the set of positions that we retain.

 * Negate the OR of all child bits and all current collision bits.
 * A missing Red move contributes zero. A missing Blue move contributes
   ONE if legal, so we can never prove a Red win by dropping a Blue option.
 * This also handles the last layer, with no successor table.

This induction is sound for ANY choice of S. Only a 1 on Blue's turn (or
a 0 at a retained, legal position on Red's turn) proves a Red win. The
opposite answer is inconclusive for unrestricted play.

The CFFI routines operate on packed Boolean arrays, 512 columns per strip.
They do not implement move selection. The transpose is a change of layout,
so the player that moves in the next backward step indexes the rows.
"""
import argparse
import os
import sys
import time
from functools import lru_cache

if sys.byteorder != "little":
    raise RuntimeError("This bit layout requires a little-endian machine.")
os.environ.setdefault("OMP_NUM_THREADS", "6")
os.environ.setdefault("OMP_WAIT_POLICY", "PASSIVE")
os.environ.setdefault("CC", "gcc")
os.environ.setdefault("LDSHARED", "gcc -shared")
import numpy as np
from cffi import FFI

ffi = FFI()
ffi.cdef('''
 void ply(void *board0, void *from, void *to, void *idx0, void *masks0, int m, int n, int k, int prev, int cap, void *scratch, int threads);
 void build(int *v, int n, int m, int *idx, int *pos, int *w, int prev, int blue);
 void masks(void *out, int *v, int n, int m);
''')
lib = ffi.verify(r"""
#if defined(__AVX512VBMI__) && defined(__GFNI__) && !defined(FORCE_SCALAR)
#define SIMD 1
#include <immintrin.h>
#endif
#include <stdint.h>
#include <string.h>
#include <omp.h>
typedef uint64_t u64;
typedef unsigned char u8;

#define ROWS 512
#define W 64
#define TILE (W*ROWS)
#if SIMD
typedef __m512i V;
#define LD(x) _mm512_load_si512((const void*)(x))
#define ST(x,v) _mm512_store_si512((void*)(x),v)
static inline __attribute__((always_inline)) void t8(V v[8]){
  V s[8],t[8];
  for(int k=0;k<8;k+=2){
    s[k]=_mm512_unpacklo_epi64(v[k],v[k+1]);
    s[k+1]=_mm512_unpackhi_epi64(v[k],v[k+1]);
  }
  for(int k=0;k<8;k+=4)for(int j=0;j<2;j++){
    t[k+j]=_mm512_shuffle_i64x2(s[k+j],s[k+2+j],0x44);
    t[k+2+j]=_mm512_shuffle_i64x2(s[k+j],s[k+2+j],0xee);
  }
  for(int k=0;k<2;k++) {
    V l=_mm512_shuffle_i64x2(t[k],t[k+4],0x88);
    V h=_mm512_shuffle_i64x2(t[k+2],t[k+6],0x88);
    V l2=_mm512_shuffle_i64x2(t[k],t[k+4],0xdd);
    V h2=_mm512_shuffle_i64x2(t[k+2],t[k+6],0xdd);
    v[k]=l;v[k+4]=h;v[k+2]=l2;v[k+6]=h2;
  }
}
// For a 512 x 512 tile, transpose 8x8 arrays of words, then
// transpose bit matrices inside words and regroup the results.
static inline void transpose(u8 *out,u8 *in){
  V tmp[8][8][8] __attribute__((aligned(64)));
  const V basis=_mm512_set1_epi64(0x8040201008040201ULL);
  const V perm=_mm512_setr_epi64(0x3830282018100800LL,0x3931292119110901LL,0x3a322a221a120a02LL,0x3b332b231b130b03LL,0x3c342c241c140c04LL,0x3d352d251d150d05LL,0x3e362e261e160e06LL,0x3f372f271f170f07LL);
  const V rev=_mm512_xor_si512(perm,_mm512_set1_epi8(56));
  V v[8],tile[8][8];
  for(int i=0;i<8;i++)for(int j=0;j<8;j++){
    for(int r=0;r<8;r++)v[r]=LD(in+i*4096+j*512+r*64);
    t8(v);
    for(int r=0;r<8;r++){
       V x=_mm512_permutexvar_epi8(rev,v[r]);
       tmp[r][i][j]=_mm512_gf2p8affine_epi64_epi8(basis,x,0);
    }
  }
  for(int r=0;r<8;r++){
    for(int i=0;i<8;i++){
      for(int j=0;j<8;j++)v[j]=tmp[r][i][j];
      t8(v);
      for(int j=0;j<8;j++)tile[j][i]=_mm512_permutexvar_epi8(perm,v[j]);
    }
    for(int j=0;j<8;j++){
      for(int i=0;i<8;i++)v[i]=tile[j][i];
      t8(v);
      for(int i=0;i<8;i++)ST(out+r*4096+j*512+i*64,v[i]);
    }
  }
}
static inline void calc(u8 *out, u8 *in, u8 *mask,int *idx,int cnt,int m){
 for(int i=0;i<cnt;i++){
   V r=_mm512_setzero_si512();
   for(int l=0;l<m;l++){
     V a=LD(in+(size_t)idx[l]*64), b=LD(mask+idx[m+l]*64);
     r=_mm512_ternarylogic_epi64(r,a,b,0xfe);
   }
   ST(out+i*64,_mm512_xor_si512(r,_mm512_set1_epi8(-1)));
   idx+=2*m;
 }
}
#else
// Swap 1-, 2-, ..., 32-bit fields between pairs of rows. In each stage
// bit k of the column index trades places with bit k of the row index.
static inline void transpose(u8 *out, u8 *in){
  u64 a[64];
  for(int i=0;i<512;i+=64)for(int j=0;j<512;j+=64){
    for(int r=0;r<64;r++)memcpy(a+r,in+(i+r)*64+j/8,8);
    u64 mask=0x5555555555555555ULL;
    for(int b=1;b<64;b*=2){
      for(int start=0;start<64;start+=2*b)for(int r=start;r<start+b;r++){
        u64 change=((a[r]>>b)^a[r+b])&mask;
        a[r]^=change<<b; a[r+b]^=change;
      }
      if (b<32)mask=~(u64)0/((1ULL<<(2*b))+1);
    }
    for(int r=0;r<64;r++)memcpy(out+(j+r)*64+i/8,a+r,8);
  }
}
static inline void calc(u8 *out,u8 *in,u8 *mask,int *idx,int cnt,int m){
  for(int i=0;i<cnt;i++){
    u64 accum[8]={0};
    for(int lane=0;lane<m;lane++){
      for(int j=0;j<8;j++){
        u64 a,b;
        memcpy(&a,in+(size_t)idx[lane]*64+j*8,8);
        memcpy(&b,mask+idx[m+lane]*64+j*8,8);
        accum[j]|=a|b;
      }
    }
    for(int j=0;j<8;j++)accum[j]=~accum[j];
    memcpy(out+i*64,accum,64);
    idx+=2*m;
  }
}
#endif
// For a missing Blue child we require that the destination be occupied.
// If it is empty the parent cannot prove a Red win. This check ensures that
// even a mistaken omission from the Blue groups cannot certify a false win.
void build(int *v,int n,int m,int *idx,int *pos,int *w,int prev,int blue){
  #pragma omp parallel for schedule(static) if(n>20000)
  for(int i=0;i<n;i++){
    int a=v[i],h=a;
    int *r=idx+2*m*i;
    for(int l=0;l<m;l++){
       int x=h%(m+1);h/=m+1;
       int nx=(x==m)?0:pos[a+w[l]];
       r[l]=nx?nx-1:prev;
       r[m+l]=l*(m+1)+x;
       if(blue && !nx && x<m) {
          // Keep the parent's collision test too. Encode the missing child
          // with a bit mask in the extra rows just after the zero sentinel.
          r[l]=prev+1+l*(m+1)+x+1;
       }
    }
  }
}
void masks(void *out, int *v, int n, int m){
  u8 *mask=out;
  #pragma omp parallel for schedule(static) if(n>20000)
  for(int j=0;j<(n+511)/512;j++){
    u8 *q=mask+(size_t)j*m*(m+1)*64;
    memset(q,0,m*(m+1)*64);
    for(int i=0;i<512 && i+512*j<n;i++){
       int h=v[j*512+i];
       for(int l=0;l<m;l++){
         int x=h%(m+1);h/=m+1;
         if(x)q[((x-1)*(m+1)+l+1)*64+i/8]|=1<<(i&7);
       }
    }
  }
}
void ply(void *board0, void *from, void *to, void *idx0, void *masks0, int m, int n, int k, int prev, int cap, void *scratch, int threads){
 u8 *board=board0,*masks=masks0;
 int *idx=idx0,*src=from,*dst=to;
 #pragma omp parallel for schedule(static) num_threads(threads)
 for(int j=0;j<k;j++){
   u8 *in=(u8*)scratch+(size_t)omp_get_thread_num()*cap*64;
   u8 out[TILE] __attribute__((aligned(64)));
   u8 *mask=masks+(size_t)j*m*(m+1)*64;
   for(int r=0;r<prev;r++)memcpy(in+r*TILE,board+(size_t)src[j*prev+r]*TILE,TILE);
   memset(in+prev*TILE,0,64);
   for(int z=0;z<m*(m+1)*64;z++)in[prev*TILE+64+z]=~mask[z];
   for(int r=0;r<n;r++){
     int *f=idx+r*512*2*m;
     if(m==8)calc(out,in,mask,f,512,8);
     else if(m==7)calc(out,in,mask,f,512,7);
     else if(m==6)calc(out,in,mask,f,512,6);
     else calc(out,in,mask,f,512,m);
     transpose(board+(size_t)dst[j*n+r]*TILE,out);
   }
 }
}
""",extra_compile_args=['-O3','-fopenmp','-march=native'] + (['-DFORCE_SCALAR'] if os.environ.get('LANES_SCALAR') else []),extra_link_args=['-fopenmp'])

# The Python side chooses which positions to keep. Every vector has m digits
# in base m+1, with lane 1 in the least significant digit.
def ptr(a):
    assert a.flags.c_contiguous
    return ffi.cast("void *", a.ctypes.data)


def ip(a):
    assert a.flags.c_contiguous and a.dtype == np.int32
    return ffi.cast("int *", a.ctypes.data)


def aligned(shape):
    count = int(np.prod(shape))
    buf = np.empty(count + 64, np.uint8)
    start = (-buf.ctypes.data) % 64
    return buf[start:start + count].reshape(shape)


def blocks(codes):
    return (len(codes) + 511) // 512


def decode(m, codes):
    result = np.empty((m, len(codes)), np.uint8)
    for i in range(m):
        result[i] = codes % (m + 1)
        codes = codes // (m + 1)
    return result


def buckets(m):
    # Generate the m-1 free coordinates once. Group by sum of the digits.
    codes = np.arange((m + 1)**(m - 1), dtype=np.int32)
    total = decode(m, codes).sum(axis=0, dtype=np.uint8)
    return [codes[total == j] for j in range(m * (m - 1) + 1)]


def insert_lane(m, bucket, t, lane):
    # Return codes with total t and a positive digit in the selected lane.
    unit = (m + 1)**(lane - 1)
    chunks = []
    for value in range(1, m + 1):
        if 0 <= t - value < len(bucket):
            v = bucket[t - value]
            chunks.append((v // unit * (m + 1) + value) * unit + v % unit)
    return np.concatenate(chunks) if chunks else np.empty(0, np.int32)


def root_table(grid, pool, x, y):
    # Unpack only small opening layers. The fixed player indexes the rows.
    result = np.zeros((sum(map(len, y)), sum(map(len, x))), np.uint8)
    i = 0
    for h, fixed in enumerate(y):
        j = 0
        for l, row in enumerate(x):
            if (h, l) in grid:
                tiles = pool[grid[h, l]].transpose(0, 2, 1, 3)
                buf = tiles.reshape(512 * blocks(fixed), 64 * blocks(row))
                bits = np.unpackbits(buf, axis=1, bitorder="little")
                result[i:i + len(fixed), j:j + len(row)] = bits[:len(fixed), :len(row)]
            j += len(row)
        i += len(fixed)
    return np.concatenate(x), np.concatenate(y), result


def retrograde(m, layers, memory_mib, log=False, observe=None, reverse=False,
               *, terminal_height=None):
    """Apply the same checked recurrence to any collection of retained pairs.

    Each layer supplies (t, side, rows, fixed, links). The lists rows and
    fixed partition each player's vector codes into groups. links[h] lists
    the groups of rows to keep against fixed group h. Adjacent layers share
    one list of vectors, since only the moving player changes a coordinate.
    For a deadline test only, declare the starting layer terminal: neither
    player can move there. The 9 x 9 proofs always use the normal rules.
    """
    threads = int(os.environ["OMP_NUM_THREADS"])
    total_tiles = memory_mib * 32
    pool = aligned((total_tiles, 512, 64))
    free = np.arange(total_tiles, dtype=np.int32)
    powers = (m + 1)**np.arange(m, dtype=np.int32)
    index = np.zeros((m + 1)**m, dtype=np.int32)
    grid, previous, scratch = {}, [], None
    capacity = 0
    peak, volume = 0, 0
    start = time.monotonic()
    for t, side, rows, fixed, links in layers:
        terminal = 2 * t + side == terminal_height
        if terminal:
            assert not previous
        if reverse:
            rows = [np.ascontiguousarray(v[::-1]) for v in rows]
            fixed = [np.ascontiguousarray(v[::-1]) for v in fixed]
        jobs = []
        used = 0
        for h, x in enumerate(fixed):
            if not len(x):
                continue
            src = [j for j in range(len(previous)) if (j, h) in grid]
            dst = [j for j in links[h] if len(rows[j])]
            p = sum(blocks(previous[j]) for j in src)
            q = sum(blocks(rows[j]) for j in dst)
            jobs.append((q - p, h, src, dst, p, q))
            used += blocks(x) * q
        if used > total_tiles:
            raise MemoryError(f"layer {t} needs {used / 32:.1f} MiB in tiles")
        volume += used * 512**2
        peak = max(peak, used)
        if log and side == 0 and (t % 5 == 0 or t == 1):
            print(f"  t={t:2d}   {used/32:7.1f} MiB   {time.monotonic()-start:6.1f}s", flush=True)

        # Each thread copies one 512-column strip before reusing its tiles.
        # Process shrinking groups first to make room for growing groups.
        new_grid = {}
        for _, h, src, dst, p, q in sorted(jobs):
            x = fixed[h]
            k = blocks(x)
            if src:
                inp = np.ascontiguousarray(np.hstack([grid[j, h].T for j in src]))
            else:
                inp = np.empty((k, 0), np.int32)
            assert inp.shape == (k, p)
            if p > q:
                free = np.concatenate([free, inp[:, q:].ravel()])
                out = np.ascontiguousarray(inp[:, :q])
            elif p == q:
                out = inp
            else:
                need = k * (q - p)
                assert len(free) >= need
                out = np.hstack([inp, free[-need:].reshape(k, -1)])
                free = free[:-need]
            if not q:
                continue
            if capacity < 512 * p + 1 + m * (m + 1):
                scratch = None
                capacity = (p + 16) * 512
                scratch = aligned((threads, capacity, 64))

            masks = aligned((k, m, m + 1, 64))
            lib.masks(ptr(masks), ip(x), len(x), m)
            offsets = np.empty((q * 512, 2 * m), np.int32)
            offset = 0
            for j in src:
                codes = previous[j]
                index[codes] = np.arange(offset + 1, offset + 1 + len(codes), dtype=np.int32)
                offset += 512 * blocks(codes)
            assert offset == 512 * p
            offset = 0
            for j in dst:
                codes = rows[j]
                lib.build(ip(codes), len(codes), m, ip(offsets[offset:]),
                          ip(index), ip(powers), 512 * p, int(side == 0 and not terminal))
                end = offset + 512 * blocks(codes)
                offsets[offset + len(codes):end] = 0
                new_grid[h, j] = out[:, offset//512:end//512]
                offset = end
            for j in src:
                index[previous[j]] = 0
            lib.ply(ptr(pool), ptr(inp), ptr(out), ptr(offsets), ptr(masks),
                    m, q, k, p, capacity, ptr(scratch), threads)
            del offsets, masks

        grid, previous = new_grid, fixed
        assert len(free) + used == total_tiles
        if observe and t <= 4:
            observe(t, side, *root_table(grid, pool, rows, fixed))
    if log:
        print(f"  {volume:,} bits evaluated including padding, peak {peak/32:.1f} MiB of tiles")
    return root_table(grid, pool, rows, fixed)


def table_row(n, duration, reverse=False):
    """Compute all winning Blue openings and verify the proposed game length."""
    if not 2 <= n <= 8:
        raise ValueError("Full tables are intended for sides 2 to 8. Use the opening proof for 9.")
    m = n - 1
    codes = np.arange(n**m, dtype=np.int32)
    sums = decode(m, codes).sum(axis=0, dtype=np.uint8)
    vectors = [codes[sums == t] for t in range(m*m + 1)]
    # One square of tiles at the widest layer is enough. Each MiB fits 32 tiles.
    memory_mib = (max(map(blocks, vectors))**2 + 31) // 32

    def layers(last):
        # One group per player, retaining every pair. Stop just after Blue
        # opens, so the final column tells us which openings leave Red lost.
        for height in range(last, 0, -1):
            t, side = divmod(height, 2)
            yield t, side, [vectors[t]], [vectors[t + side]], [[0]]

    def openings(deadline=None):
        # If the game goes past d moves, the player who made move d+1 wins.
        stop = None if deadline is None else deadline + 1
        last = 2*m*m if stop is None else stop
        red, blue, loss = retrograde(m, layers(last), memory_mib, reverse=reverse,
                                     terminal_height=stop)
        lanes = {n**i: i + 1 for i in range(m)}
        assert red.tolist() == [0] and sorted(blue.tolist()) == sorted(lanes)
        return sorted(lanes[code] for code in blue[loss[:, 0] != 0])

    wins = openings()
    blue_wins = bool(wins)
    assert (duration % 2 == 1) == blue_wins
    assert bool(openings(duration)) == blue_wins
    if duration >= 2:
        assert bool(openings(duration - 2)) != blue_wins
    return wins


def check_table(reverse=False):
    for n, duration in enumerate((1, 6, 11, 26, 35, 62, 69), start=2):
        wins = table_row(n, duration, reverse)
        winner = "Blue" if wins else "Red"
        unit = "move" if duration == 1 else "moves"
        print(f"n={n}: {winner}, winning Blue openings {wins}, {duration} {unit}", flush=True)


def pin_layers(m):
    # Red stays on (1,1). Blue's lane 1 is blocked on the starting edge.
    # Once Red has taken 25 turns we ask Red to have opened lanes 2 and 8.
    # Stop at Blue's turn after t=56, since Blue has no moves beyond that.
    bucket = buckets(m)
    blue = None
    for t in range(m * (m - 1), 0, -1):
        v = bucket[t-1] * (m + 1) + 1
        if m == 8 and t >= 25:
            mask = (v // 9 % 9 > 0) & (v // 9**7 > 0)
            v = v[mask]
        red = [v]
        if blue is not None:
            yield t, 1, red, blue, [[0]]
        blue = [bucket[t] * (m + 1)]
        yield t, 0, blue, red, [[0]]

def test_packed():
    # Compare with NumPy, including missing children and both choices of mover.
    rng = np.random.default_rng(98471)
    m = 8
    powers = (m + 1)**np.arange(m, dtype=np.int32)
    src = np.arange(6, dtype=np.int32).reshape(2, 3)
    dst = np.arange(6, 10, dtype=np.int32).reshape(2, 2)
    threads = int(os.environ["OMP_NUM_THREADS"])
    scratch = aligned((threads, 2048, 64))
    pool = aligned((10, 512, 64))
    masks = aligned((2, m, m + 1, 64))
    x = rng.integers(0, 9**m, size=1024, dtype=np.int32)
    v = rng.integers(0, 9**m, size=1024, dtype=np.int32)
    index = np.zeros(9**m, np.int32)
    # Avoid querying pointer indexes out of range for finished pieces.
    a, b = decode(m, v), decode(m, x)
    ch = v[None, :] + powers[:, None]
    ch[a == m] = 0
    index[ch] = rng.integers(0, 1537, size=ch.shape, dtype=np.int32)
    index[ch[1::2, ::2]] = 0
    lib.masks(ptr(masks), ip(x), len(x), m)
    offsets = np.empty((1024, 2 * m), np.int32)
    for blue in (0, 1):
        lib.build(ip(v), len(v), m, ip(offsets), ip(index), ip(powers), 1536, blue)
        pool[:] = rng.integers(0, 256, size=pool.shape, dtype=np.uint8)
        lib.ply(ptr(pool), ptr(src), ptr(dst), ptr(offsets), ptr(masks),
                m, 2, 2, 3, 2048, ptr(scratch), threads)
        before = np.unpackbits(pool[src].transpose(1, 2, 0, 3).reshape(1536, 128),
                               axis=1, bitorder="little")
        after = np.unpackbits(pool[dst].transpose(0, 2, 1, 3).reshape(1024, 128),
                              axis=1, bitorder="little").T
        expected = np.ones_like(after)
        for i in range(m):
            height = a[i].astype(int)
            clash = (height[:, None] > 0) & (b[height - 1] == i + 1)
            nxt = index[ch[i]]
            # A represented child normally carries a zero for a collision.
            # Here the child is synthetic, so use its random bit directly.
            missing = blue & (b[np.minimum(m - 1, height)] != i + 1)
            child = np.where(nxt[:, None] > 0, before[nxt - 1], missing)
            expected[clash | ((height[:, None] < m) & (child > 0))] = 0
        np.testing.assert_array_equal(after, expected)


def small_minimax(m, first, pin):
    """Plain recursion from the real board, independent of the packed kernel."""
    def moves(x, y):
        for i, height in enumerate(x):
            if height < m and y[height] != i + 1:
                yield x[:i] + (height + 1,) + x[i+1:]

    @lru_cache(None)
    def red_wins(a, b):
        for new_a in moves(a, b):
            if not any(red_wins(new_a, new_b) for new_b in moves(b, new_a)
                       if not pin or new_b[0] == 1):
                return False
        return True

    blue = tuple(int(i == first) for i in range(1, m + 1))
    red = tuple(int(i == (1 if pin else 2)) for i in range(1, m + 1))
    answer = red_wins(blue, red)
    red_wins.cache_clear()
    return answer


def unrestricted_layers(m):
    bucket = buckets(m)
    blue = None
    for t in range(m*m, 0, -1):
        red = [insert_lane(m, bucket, t, 2)]
        if blue is not None:
            yield t, 1, red, blue, [[0]]
        blue = [insert_lane(m, bucket, t, 1)]
        yield t, 0, blue, red, [[0]]


def test_small():
    test_packed()
    for m in (3, 4):
        for pin in (True, False):
            layers = pin_layers(m) if pin else unrestricted_layers(m)
            a, b, result = retrograde(m, layers, 8)
            for col, code in enumerate(a):
                i = next(j for j in range(1, m+1) if (m+1)**(j-1) == code)
                assert result[0, col] == small_minimax(m, i, pin)
    print("NumPy comparison and direct minimax tests passed.", flush=True)

# The following filters merely choose the subset we try to certify. They
# never supply game values. All omitted legal Blue moves count against us.
#
# Group 7 consists of boards on which Red still pins Blue at (1,2).
# The other groups use Red's lane 3 height and whether lane 1 has started.
# When Red's third piece advances, a pin of Blue 1 can become a pin of
# Blue 2. This is why the retained ranges depend on these two Blue lanes.

CUTOFF = {
    28: 44, 29: 45, 30: 49, 32: 49, 33: 45, 34: 37, 35: 34,
    36: 33, 37: 32, 38: 25, 39: 32, 40: 38, 41: 44, 42: 55,
    43: 62, 44: 85, 45: 94, 46: 116, 47: 131,
}


def score(t, d):
    """A memory-saving ordering of Red vectors. Smaller scores are retained."""
    b, c = d[0], d[2]
    def level(*turns):
        return sum(t >= v for v in turns)
    # Extra preference for waiting in lanes 1 and 3.
    early = (
        ((b > 0) | (c < 3) | (t >= 35))
        & ((b+c <= 4+level(33, 41, 42, 43, 44, 45, 46, 47)) | (t >= 48))
        & ((b <= level(1, 33, 41, 43, 45, 46, 47, 48)) | ((c == 1) & (b <= 2) & (t >= 30)))
        & (c <= 2 + level(33, 40, 43, 45, 47, 48))
    )
    pos = lambda a: np.maximum(a, 0)
    result = 10 * pos(b-1) + 11 * pos(c-2) + 7 * (~early)
    result += (c == 0) * max(0, 2*(t-22))
    result += 2 * (c == 2) + 2 * ((b >= 1) & (c == 2))
    for lane in (2, 4, 5, 6, 7, 8):
        h = d[lane-1]
        result += pos(4-h) * pos(5-h)
    result += 3*pos(4-d[1]) + pos(4-d[6]) + pos(4-d[7]) + 2*pos(5-d[4])
    result -= 6 * ((c == 3) & (b == 1))
    result += 5 * ((c >= 3) & (b == 0)) + 3 * ((c >= 3) & (b >= 2))
    return result


def red_groups(codes, t):
    d = decode(8, codes)
    b, c = d[0], d[2]
    fresh = (d[1] == 1) & (b == 0)
    limit_1 = sum(t >= turn for turn in (1, 28, 35, 40, 43, 45, 46, 47))
    limit_3 = 2 + sum(t >= turn for turn in (32, 37, 41, 43, 45, 47))
    keep = ((d[1] >= 2) & (b <= limit_1) & (c <= limit_3)
            & ((c > 0) | (b == 0)) & ((c < 3) | (b > 0) | (t >= 34)))
    if t in CUTOFF:
        keep[keep] = score(t, d[:, keep].astype(np.int32)) <= CUTOFF[t]
    group = np.minimum(c.astype(np.int32), 3)*2 - (b == 0)
    group[c == 0] = 0
    return [codes[keep & (group == h)] for h in range(7)] + [codes[fresh]]


def blue_groups(codes):
    # Blue's first coordinate is grouped as 1, 2, 3..8. For the second,
    # 0 and 1 share a group, and the remaining heights are separate.
    first = np.minimum(codes % 9, 3)
    second = np.maximum(1, codes // 9 % 9)
    key = 8*(first - 1) + second - 1
    return [codes[key == h] for h in range(24)]


def paired(t, side, blue, red):
    first, second = 1 + blue//8, 1 + blue%8
    if red == 7:
        return first == 1
    if red == 0:
        return first <= 1 + side
    if red == 1:
        return first <= 2
    if red == 2:
        return first == 2
    if red in (4, 6) and first == 1:
        return False
    if red in (3, 4):
        if t <= 34 or (t == 35 and red == 4):
            return second == 2
        return t >= 38 or second <= 2
    if t <= 36:
        return 2 <= second <= t - 30 + side
    if t < 39:
        return second <= t - 30 + side
    return True


def corner_layers(last):
    # t is Red's move count. On Blue's turn total progress is (t,t).
    # On Red's turn it is (t+1,t). At the top retained layer the checked
    # missing-child rule forces Blue to be really stuck for Red to win.
    bucket = buckets(8)
    blue = None
    for t in range(last, 0, -1):
        red = red_groups(insert_lane(8, bucket, t, 2), t)
        if blue is not None:
            links = [[r for r in range(8) if paired(t, 1, a, r)] for a in range(24)]
            yield t, 1, red, blue, links
        blue = blue_groups(insert_lane(8, bucket, t, 1))
        links = [[a for a in range(24) if paired(t, 0, a, r)] for r in range(8)]
        yield t, 0, blue, red, links


def opening(t, side, x, y, z):
    if t == 2 and side == 0:
        print("After 1,2, these second moves by Blue have the indicated certified Red replies")
        for j in range(2, 9):
            col = np.flatnonzero(x == 1 + 9**(j - 1)).item()
            replies = [i for i in range(2, 9)
                       if np.any((y == 9 + 9**(i - 1)) & z[:, col].astype(bool))]
            print(f"  {j} -> {replies}", flush=True)
    if t == 3 and side == 0:
        row = np.flatnonzero(y == 99).item()
        col = np.flatnonzero(x == 11).item()
        print("Red win certified after 1,2,2,2,1,3 =", bool(z[row, col]), flush=True)


def replay(history):
    """Read the successive lane numbers from the initial position."""
    if len(history) % 2 != 1 or any(s not in "12345678" for s in history):
        raise ValueError("Use an odd number of digits from 1 to 8, ending on a Blue move.")
    a, b = [0]*8, [0]*8
    for step, s in enumerate(history):
        own, other = (a, b) if step % 2 == 0 else (b, a)
        lane = int(s)
        x = own[lane - 1]
        if x == 8 or other[x] == lane:
            raise ValueError(f"Illegal move {step + 1} in lane {lane}.")
        own[lane - 1] += 1
    return a, b


def descendants(layers, a, b):
    """Progress never decreases. Restrict each vector to this lower bound.

    On the final layer only the specified Blue vector and possible one-step
    Red continuations remain. The same group numbers and links still apply.
    """
    def restrict(groups, lower):
        tests = [(9**i, h) for i, h in enumerate(lower) if h]
        result = []
        for v in groups:
            keep = np.ones(len(v), dtype=bool)
            for w, h in tests:
                keep &= v // w % 9 >= h
            result.append(v[keep])
        return result

    shared = None
    for t, side, rows, fixed, links in layers:
        if shared is None:
            shared = restrict(fixed, b)
        subrows = restrict(rows, a if side == 0 else b)
        yield t, side, subrows, shared, links
        if side == 0 and t == sum(a):
            return
        shared = subrows


def reply(history, last=64, reverse=False):
    a, b = replay(history)
    corner = history[0] == '1'
    if sum(a) > (last if corner else 56):
        return []
    layers = corner_layers(last) if corner else pin_layers(8)
    x, y, z = retrograde(8, descendants(layers, a, b),
                         6700 if corner else 7300, log=True, reverse=reverse)
    if not len(x):
        return []
    encode = lambda v: sum(h * 9**i for i, h in enumerate(v))
    assert x.tolist() == [encode(a)]
    return [j + 1 for j, h in enumerate(b)
            if h < 8 and a[h] != j + 1
            and np.any((y == encode(b) + 9**j) & (z[:, 0] == 1))]


def main():
    ap = argparse.ArgumentParser(description="Verify the Crossing Lanes calculations.")
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--table", action="store_true",
                      help="Check all openings and optimal durations for n = 2 through 8.")
    mode.add_argument("--case", choices=("pin", "corner", "both", "small"), default="both")
    mode.add_argument("--reply", metavar="MOVES",
                      help="Find certified Red replies to an odd-length sequence such as 12221.")
    ap.add_argument("--reverse", action="store_true", help="Reverse the layout within each group.")
    ap.add_argument("--last", type=int, default=64, choices=range(5, 65),
                    help="Allow up to this many Red turns in the lane-1 case.")
    args = ap.parse_args()
    if not __debug__:
        raise SystemExit("Run with assertions enabled.")
    if args.reply is not None:
        try:
            replay(args.reply)
        except ValueError as err:
            ap.error(str(err))
    test_small()
    if args.table:
        check_table(args.reverse)
        return
    if args.reply is not None:
        moves = reply(args.reply, args.last, args.reverse)
        if moves:
            print("Certified winning Red replies:", moves)
        else:
            print("No certified reply in this subset. This does not establish a Blue win.")
        return
    if args.case in ("pin", "both"):
        print("Blue opens a lane other than 1. Red replies in lane 1 and holds.", flush=True)
        x, y, z = retrograde(8, pin_layers(8), 7300, log=True, reverse=args.reverse)
        assert y.tolist() == [1] and sorted(x.tolist()) == [9**j for j in range(1, 8)]
        print("Loss bits after these openings:", z.tolist(), flush=True)
        if not z.all():
            raise SystemExit("Pin test inconclusive")
    if args.case in ("corner", "both"):
        print("Blue opens 1. Red replies 2.", flush=True)
        x, y, z = retrograde(8, corner_layers(args.last), 6700, log=True,
                             observe=opening, reverse=args.reverse)
        assert x.tolist() == [1] and y.tolist() == [9]
        print("Loss bit for Blue after 1,2:", int(z[0,0]), flush=True)
        if not z[0,0]:
            raise SystemExit("Lane-1 test inconclusive at this cutoff")
    if args.case == "both":
        print("VERIFIED: Red wins against all eight openings.")


if __name__ == "__main__":
    main()
