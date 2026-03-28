import { parseIPv4Raw } from './ipv4.ts'
import { parseIPv6Raw, ipv6RawBuf } from './ipv6.ts'
import { parsePrefixInline } from './cidr.ts'

// Layout per entry: [kind, v4_ip, w0, w1, w2, w3, prefix]
const STRIDE = 7
const K_KIND = 0
const K_V4 = 1
const K_W0 = 2
const K_W1 = 3
const K_W2 = 4
const K_W3 = 5
const K_PREFIX = 6

const NO_PREFIX = -1

// Two-generation LRU cache for parsed sort keys
const HALF_CACHE = 5000
let young = new Map<string, number>()
let old = new Map<string, number>()

// Pooled buffers for sortIPs — reused across calls, shrink if 4x oversized
const SORT_POOL_MIN = 64 * STRIDE
let _sortStore = new Float64Array(SORT_POOL_MIN)
let _sortIndices: number[] = []
let cacheStore = new Float64Array(HALF_CACHE * 2 * STRIDE)
let cacheIdx = 0

function cacheGet(s: string): number {
  let v = young.get(s)
  if (v !== undefined) return v
  v = old.get(s)
  if (v !== undefined) { young.set(s, v); return v }
  return -1
}

function cachePut(s: string, offset: number): void {
  if (young.size >= HALF_CACHE) {
    old = young
    young = new Map()
  }
  young.set(s, offset)
}

function ensureCacheStore(needed: number): void {
  if (needed <= cacheStore.length) return
  const next = new Float64Array(needed * 2)
  next.set(cacheStore)
  cacheStore = next
}

function _parseInto(store: Float64Array, offset: number, s: string, ipEnd: number, prefix: number): void {
  const ip = parseIPv4Raw(s, 0, ipEnd)
  if (ip !== -1) {
    store[offset + K_KIND] = 4
    store[offset + K_V4] = ip
    store[offset + K_PREFIX] = prefix
    return
  }
  if (parseIPv6Raw(s, ipEnd)) {
    store[offset + K_KIND] = 6
    store[offset + K_W0] = ipv6RawBuf[0]!
    store[offset + K_W1] = ipv6RawBuf[1]!
    store[offset + K_W2] = ipv6RawBuf[2]!
    store[offset + K_W3] = ipv6RawBuf[3]!
    store[offset + K_PREFIX] = prefix
    return
  }
  store[offset + K_KIND] = 0
  store[offset + K_PREFIX] = prefix
}

function parseForSortCached(s: string): number {
  const cached = cacheGet(s)
  if (cached !== -1) return cached

  const offset = cacheIdx
  ensureCacheStore(offset + STRIDE)
  cacheIdx += STRIDE

  cacheStore[offset + K_PREFIX] = NO_PREFIX

  const slashIdx = s.indexOf('/')
  if (slashIdx === -1) {
    _parseInto(cacheStore, offset, s, s.length, NO_PREFIX)
  } else {
    const prefix = parsePrefixInline(s, slashIdx + 1, s.length, 128)
    if (prefix !== -1) {
      _parseInto(cacheStore, offset, s, slashIdx, prefix)
    }
  }

  cachePut(s, offset)
  return offset
}

function _compare(store: Float64Array, oa: number, ob: number, sa: string, sb: string): number {
  const ka = store[oa + K_KIND]!
  const kb = store[ob + K_KIND]!

  if (ka === 0 && kb === 0) return sa < sb ? -1 : sa > sb ? 1 : 0
  if (ka === 0) return 1
  if (kb === 0) return -1

  if (ka !== kb) return ka === 4 ? -1 : 1

  let cmp: number
  if (ka === 4) {
    cmp = store[oa + K_V4]! - store[ob + K_V4]!
  } else {
    cmp = store[oa + K_W0]! - store[ob + K_W0]!
    if (cmp === 0) cmp = store[oa + K_W1]! - store[ob + K_W1]!
    if (cmp === 0) cmp = store[oa + K_W2]! - store[ob + K_W2]!
    if (cmp === 0) cmp = store[oa + K_W3]! - store[ob + K_W3]!
  }

  if (cmp !== 0) return cmp

  const defaultPfx = ka === 4 ? 32 : 128
  const pa = store[oa + K_PREFIX]!
  const pb = store[ob + K_PREFIX]!
  return (pa === NO_PREFIX ? defaultPfx : pa) - (pb === NO_PREFIX ? defaultPfx : pb)
}

/**
 * Compares two IP address or CIDR strings for sort ordering.
 * IPv4 sorts before IPv6. Invalid strings sort last, ordered lexicographically.
 * Results are cached across calls.
 * @param a - First IP/CIDR string
 * @param b - Second IP/CIDR string
 * @returns Negative if a < b, positive if a > b, zero if equal
 */
export function compareIPs(a: string, b: string): number {
  const oa = parseForSortCached(a)
  const ob = parseForSortCached(b)
  return _compare(cacheStore, oa, ob, a, b)
}

/**
 * Sorts an array of IP address and CIDR strings in network order.
 * IPv4 addresses sort before IPv6. Invalid strings sort last.
 * CIDR entries with the same network sort by prefix length.
 * @param ips - Array of IP/CIDR strings
 * @returns A new sorted array
 */
export function sortIPs(ips: string[]): string[] {
  const n = ips.length
  if (n <= 1) return n === 0 ? [] : [ips[0]!]

  const needed = n * STRIDE
  if (_sortStore.length < needed) {
    _sortStore = new Float64Array(needed)
  } else if (_sortStore.length > SORT_POOL_MIN && _sortStore.length > needed * 4) {
    _sortStore = new Float64Array(needed)
  }
  const store = _sortStore

  for (let i = 0; i < n; i++) {
    const off = i * STRIDE
    store[off + K_PREFIX] = NO_PREFIX

    const s = ips[i]!
    const slashIdx = s.indexOf('/')
    if (slashIdx === -1) {
      _parseInto(store, off, s, s.length, NO_PREFIX)
    } else {
      const prefix = parsePrefixInline(s, slashIdx + 1, s.length, 128)
      if (prefix !== -1) {
        _parseInto(store, off, s, slashIdx, prefix)
      }
    }
  }

  if (_sortIndices.length < n) {
    _sortIndices = new Array<number>(n)
  } else if (_sortIndices.length > 64 && _sortIndices.length > n * 4) {
    _sortIndices = new Array<number>(n)
  }
  const indices = _sortIndices
  for (let i = 0; i < n; i++) indices[i] = i

  if (n <= 16) {
    for (let i = 1; i < n; i++) {
      const key = indices[i]!
      const keyOff = key * STRIDE
      let j = i - 1
      while (j >= 0) {
        const jIdx = indices[j]!
        if (_compare(store, jIdx * STRIDE, keyOff, ips[jIdx]!, ips[key]!) <= 0) break
        indices[j + 1] = jIdx
        j--
      }
      indices[j + 1] = key
    }
  } else {
    indices.sort((ai, bi) => _compare(store, ai * STRIDE, bi * STRIDE, ips[ai]!, ips[bi]!))
  }

  const result = new Array<string>(n)
  for (let i = 0; i < n; i++) result[i] = ips[indices[i]!]!
  return result
}

/**
 * Clears the internal sort comparison cache.
 */
export function clearSortCache(): void {
  young = new Map()
  old = new Map()
  cacheIdx = 0
}
