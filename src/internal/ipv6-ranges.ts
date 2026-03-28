import type { IPv6Addr, IPv6RangeName } from '../types.ts'

const _V6_W0 =     [0x00000000, 0x00000000, 0x0064FF9B, 0x00000000, 0x00000000, 0x01000000, 0x20010004, 0x2620004F, 0x20010002, 0x20010DB8, 0x20010003, 0x20010000, 0x20010010, 0x20010020, 0x20010030, 0x20010000, 0x20020000, 0xFE800000, 0xFF000000, 0xFC000000]
const _V6_W1 =     [0, 0, 0, 0, 0, 0, 0x01120000, 0x80000000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const _V6_W2 =     [0, 0, 0, 0x0000FFFF, 0xFFFF0000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const _V6_W3 =     [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
const _V6_PREFIX = [128, 128, 96, 96, 96, 64, 48, 48, 48, 32, 32, 32, 28, 28, 28, 23, 16, 10, 8, 7]
const _V6_NAMES: IPv6RangeName[] = [
  'loopback', 'unspecified', 'rfc6052', 'ipv4Mapped', 'rfc6145',
  'discard', 'as112v6', 'as112v6', 'benchmarking', 'reserved',
  'amt', 'teredo', 'deprecated', 'orchid2', 'droneRemoteIdProtocolEntityTags',
  'reserved', '6to4', 'linkLocal', 'multicast', 'uniqueLocal',
]

// Pre-masked range tables: masks and expected values for each of the 4 uint32 words
const V6_COUNT = _V6_W0.length
const V6R_MW0 = new Uint32Array(V6_COUNT)
const V6R_MW1 = new Uint32Array(V6_COUNT)
const V6R_MW2 = new Uint32Array(V6_COUNT)
const V6R_MW3 = new Uint32Array(V6_COUNT)
const V6R_KM0 = new Uint32Array(V6_COUNT)
const V6R_KM1 = new Uint32Array(V6_COUNT)
const V6R_KM2 = new Uint32Array(V6_COUNT)
const V6R_KM3 = new Uint32Array(V6_COUNT)
const V6R_NAMES: IPv6RangeName[] = new Array(V6_COUNT)

for (let i = 0; i < V6_COUNT; i++) {
  const p = _V6_PREFIX[i]!
  const m0 = prefixMaskV6(p, 0)
  const m1 = prefixMaskV6(p, 1)
  const m2 = prefixMaskV6(p, 2)
  const m3 = prefixMaskV6(p, 3)
  V6R_MW0[i] = (_V6_W0[i]! & m0) >>> 0
  V6R_MW1[i] = (_V6_W1[i]! & m1) >>> 0
  V6R_MW2[i] = (_V6_W2[i]! & m2) >>> 0
  V6R_MW3[i] = (_V6_W3[i]! & m3) >>> 0
  V6R_KM0[i] = m0
  V6R_KM1[i] = m1
  V6R_KM2[i] = m2
  V6R_KM3[i] = m3
  V6R_NAMES[i] = _V6_NAMES[i]!
}

/**
 * Tests whether an IPv6 address matches a CIDR prefix using raw uint32 words.
 * @param aw0 - Address word 0 (bits 0-31)
 * @param aw1 - Address word 1 (bits 32-63)
 * @param aw2 - Address word 2 (bits 64-95)
 * @param aw3 - Address word 3 (bits 96-127)
 * @param nw0 - Network word 0
 * @param nw1 - Network word 1
 * @param nw2 - Network word 2
 * @param nw3 - Network word 3
 * @param prefix - Prefix length (0-128)
 * @returns True if the address is within the network prefix
 */
export function matchesCidr(
  aw0: number, aw1: number, aw2: number, aw3: number,
  nw0: number, nw1: number, nw2: number, nw3: number,
  prefix: number,
): boolean {
  if (prefix === 0) return true

  if (prefix <= 32) {
    const mask = (0xFFFFFFFF << (32 - prefix)) >>> 0
    return (aw0 & mask) === (nw0 & mask)
  }
  if (aw0 !== nw0) return false

  if (prefix <= 64) {
    if (prefix === 32) return true
    const mask = (0xFFFFFFFF << (64 - prefix)) >>> 0
    return (aw1 & mask) === (nw1 & mask)
  }
  if (aw1 !== nw1) return false

  if (prefix <= 96) {
    if (prefix === 64) return true
    const mask = (0xFFFFFFFF << (96 - prefix)) >>> 0
    return (aw2 & mask) === (nw2 & mask)
  }
  if (aw2 !== nw2) return false

  if (prefix === 128) return aw3 === nw3
  const mask = (0xFFFFFFFF << (128 - prefix)) >>> 0
  return (aw3 & mask) === (nw3 & mask)
}

/**
 * Computes the bitmask for a specific 32-bit word of an IPv6 prefix.
 * @param prefix - Prefix length (0-128)
 * @param wordOffset - Which 32-bit word (0-3)
 * @returns The uint32 mask for that word
 */
export function prefixMaskV6(prefix: number, wordOffset: number): number {
  const lo = wordOffset * 32
  const hi = lo + 32
  if (prefix >= hi) return 0xFFFFFFFF
  if (prefix <= lo) return 0
  return (0xFFFFFFFF << (hi - prefix)) >>> 0
}

/**
 * Classifies an IPv6 address into its IANA-assigned range.
 * @param addr - The IPv6 address
 * @returns The range name (e.g. "uniqueLocal", "loopback", "unicast")
 */
export function ipv6Range(addr: IPv6Addr): IPv6RangeName {
  const w0 = addr.w0

  const top3 = w0 >>> 29
  if (top3 === 1) {
    const top16 = w0 >>> 16
    if (top16 !== 0x2001 && top16 !== 0x2002 && top16 !== 0x2620) return 'unicast'
  } else if ((top3 - 2) >>> 0 <= 3) {
    return 'unicast'
  }

  const w1 = addr.w1, w2 = addr.w2, w3 = addr.w3

  for (let i = 0; i < V6_COUNT; i++) {
    if (((w0 & V6R_KM0[i]!) >>> 0) !== V6R_MW0[i]!) continue
    if (((w1 & V6R_KM1[i]!) >>> 0) !== V6R_MW1[i]!) continue
    if (((w2 & V6R_KM2[i]!) >>> 0) !== V6R_MW2[i]!) continue
    if (((w3 & V6R_KM3[i]!) >>> 0) !== V6R_MW3[i]!) continue
    return V6R_NAMES[i]!
  }
  return 'unicast'
}

/**
 * Checks whether an IPv6 address is private (unique-local, multicast, link-local, or loopback).
 * @param addr - The IPv6 address
 * @returns True if the address is non-globally-routable
 */
export function isPrivateIPv6(addr: IPv6Addr): boolean {
  const w0 = addr.w0
  if ((w0 >>> 25) === 0x7E) return true
  if ((w0 >>> 24) === 0xFF) return true
  if ((w0 >>> 22) === 0x3FA) return true
  if (w0 === 0 && addr.w1 === 0 && addr.w2 === 0 && addr.w3 === 1) return true
  return false
}

/**
 * Checks whether an IPv6 address is the loopback address (::1).
 * @param addr - The IPv6 address
 * @returns True if the address is ::1
 */
export function isLoopbackIPv6(addr: IPv6Addr): boolean {
  return addr.w0 === 0 && addr.w1 === 0 && addr.w2 === 0 && addr.w3 === 1
}

/**
 * Checks whether an IPv6 address is link-local (fe80::/10).
 * @param addr - The IPv6 address
 * @returns True if the address is in the link-local range
 */
export function isLinkLocalIPv6(addr: IPv6Addr): boolean {
  return (addr.w0 >>> 22) === 0x3FA
}
