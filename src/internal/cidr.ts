import type { IPv4Addr, IPv6Addr, IPAddr, CIDRv4, CIDRv6, CIDR } from '../types.ts'
import { parseIPv4, parseIPv4Raw, maskV4LUT } from './ipv4.ts'
import { parseIPv6, parseIPv6Raw, ipv6RawBuf } from './ipv6.ts'
import { matchesCidr, prefixMaskV6 } from './ipv6-ranges.ts'

// --- Constants & lookup tables ---

// Prebuilt IPv6 prefix masks for all prefix lengths 0-128, four uint32 words each
const V6_MASK_LUT = new Uint32Array(129 * 4)
for (let p = 0; p <= 128; p++) {
  const base = p * 4
  for (let w = 0; w < 4; w++) V6_MASK_LUT[base + w] = prefixMaskV6(p, w)
}

// --- Mutable state ---

// Last parsed IPv4 raw value from parseIPOrCIDR
export let parseIPOrCIDRv4 = 0

// --- Exports: prefix parsing ---

/**
 * Parses a decimal prefix length from a substring.
 * @param s - Source string
 * @param start - Start index of the prefix digits
 * @param end - End index (exclusive)
 * @param max - Maximum allowed prefix value
 * @returns The prefix length, or -1 if invalid
 */
export function parsePrefixInline(s: string, start: number, end: number, max: number): number {
  const len = end - start
  if (len === 0 || len > 3) return -1
  if (len > 1 && s.charCodeAt(start) === 48) return -1
  let v = 0
  for (let i = start; i < end; i++) {
    const ch = s.charCodeAt(i) - 48
    if (ch < 0 || ch > 9) return -1
    v = v * 10 + ch
  }
  return v > max ? -1 : v
}

// --- Exports: CIDR parsing ---

/**
 * Parses a CIDR string in IPv4 notation (e.g. "192.168.1.0/24").
 * @param s - The CIDR string
 * @returns The parsed CIDRv4, or null if invalid
 */
export function parseCIDRv4(s: string): CIDRv4 | null {
  const slashIdx = s.indexOf('/')
  if (slashIdx === -1) return null
  const addr = parseIPv4(s, slashIdx)
  if (addr === null) return null
  const prefix = parsePrefixInline(s, slashIdx + 1, s.length, 32)
  if (prefix === -1) return null
  return { addr, prefix, kind: 4 }
}

/**
 * Parses a CIDR string in IPv6 notation (e.g. "::1/128").
 * @param s - The CIDR string
 * @returns The parsed CIDRv6, or null if invalid
 */
export function parseCIDRv6(s: string): CIDRv6 | null {
  const slashIdx = s.indexOf('/')
  if (slashIdx === -1) return null
  const addr = parseIPv6(s, slashIdx)
  if (addr === null) return null
  const prefix = parsePrefixInline(s, slashIdx + 1, s.length, 128)
  if (prefix === -1) return null
  return { addr, prefix, kind: 6 }
}

/**
 * Parses a CIDR string, auto-detecting IPv4 or IPv6.
 * @param s - The CIDR string
 * @returns The parsed CIDR, or null if invalid
 */
export function parseCIDR(s: string): CIDR | null {
  const c0 = s.charCodeAt(0)
  if (c0 >= 48 && c0 <= 57) {
    let hasColon = false
    for (let i = 1, len = s.length; i < len; i++) {
      const ch = s.charCodeAt(i)
      if (ch === 58) { hasColon = true; break }
      if (ch === 47) break
    }
    if (!hasColon) return parseCIDRv4(s)
  }
  return parseCIDRv6(s)
}

// --- Exports: validation ---

/**
 * Checks whether a string is valid CIDR notation (IPv4 or IPv6).
 * @param s - The string to validate
 * @returns True if the string is valid CIDR
 */
export function isCIDR(s: string): boolean {
  const slashIdx = s.indexOf('/')
  if (slashIdx === -1) return false
  const c0 = s.charCodeAt(0)
  if (c0 >= 48 && c0 <= 57) {
    let hasColon = false
    for (let i = 1; i < slashIdx; i++) {
      if (s.charCodeAt(i) === 58) { hasColon = true; break }
    }
    if (!hasColon) {
      return parseIPv4Raw(s, 0, slashIdx) !== -1 && parsePrefixInline(s, slashIdx + 1, s.length, 32) !== -1
    }
  }
  return parseIPv6Raw(s, slashIdx) && parsePrefixInline(s, slashIdx + 1, s.length, 128) !== -1
}

// --- Exports: containment ---

/**
 * Checks whether an IPv4 address is within a CIDRv4 range.
 * @param ip - The IPv4 address
 * @param cidr - The CIDRv4 range
 * @returns True if the address is within the range
 */
export function ipInCIDRv4(ip: IPv4Addr, cidr: CIDRv4): boolean {
  const m = maskV4LUT[cidr.prefix]!
  return ((ip.ip & m) >>> 0) === ((cidr.addr.ip & m) >>> 0)
}

/**
 * Checks whether an IPv6 address is within a CIDRv6 range.
 * @param ip - The IPv6 address
 * @param cidr - The CIDRv6 range
 * @returns True if the address is within the range
 */
export function ipInCIDRv6(ip: IPv6Addr, cidr: CIDRv6): boolean {
  return matchesCidr(
    ip.w0, ip.w1, ip.w2, ip.w3,
    cidr.addr.w0, cidr.addr.w1, cidr.addr.w2, cidr.addr.w3,
    cidr.prefix,
  )
}

/**
 * Checks whether an IP address is within a CIDR range. Both must be the same version.
 * @param ip - The IP address (IPv4 or IPv6)
 * @param cidr - The CIDR range (IPv4 or IPv6)
 * @returns True if the address is within the range, false if mismatched versions
 */
export function ipInCIDR(ip: IPAddr, cidr: CIDR): boolean {
  if (ip.kind === 4 && cidr.kind === 4) return ipInCIDRv4(ip, cidr)
  if (ip.kind === 6 && cidr.kind === 6) return ipInCIDRv6(ip, cidr)
  return false
}

/**
 * Parses an IP string and CIDR string, then checks containment.
 * @param ipStr - The IP address string
 * @param cidrStr - The CIDR range string
 * @returns True if the IP is within the CIDR range
 */
export function isIPInCIDR(ipStr: string, cidrStr: string): boolean {
  const cidr = parseCIDR(cidrStr)
  if (cidr === null) return false
  if (cidr.kind === 4) {
    const ip = parseIPv4(ipStr)
    if (ip === null) return false
    return ipInCIDRv4(ip, cidr)
  }
  const ip = parseIPv6(ipStr)
  if (ip === null) return false
  return ipInCIDRv6(ip, cidr)
}

// --- Exports: network & broadcast ---

/**
 * Computes the network address (first address) of an IPv4 CIDR range.
 * @param cidr - The CIDRv4 range
 * @returns The network address
 */
export function networkAddressV4(cidr: CIDRv4): IPv4Addr {
  const m = maskV4LUT[cidr.prefix]!
  return { ip: (cidr.addr.ip & m) >>> 0, kind: 4 }
}

/**
 * Computes the broadcast address (last address) of an IPv4 CIDR range.
 * @param cidr - The CIDRv4 range
 * @returns The broadcast address
 */
export function broadcastAddressV4(cidr: CIDRv4): IPv4Addr {
  const m = maskV4LUT[cidr.prefix]!
  return { ip: (cidr.addr.ip | ~m) >>> 0, kind: 4 }
}

/**
 * Computes the network address (first address) of an IPv6 CIDR range.
 * @param cidr - The CIDRv6 range
 * @returns The network address
 */
export function networkAddressV6(cidr: CIDRv6): IPv6Addr {
  const base = cidr.prefix << 2
  const a = cidr.addr
  return {
    w0: (a.w0 & V6_MASK_LUT[base]!) >>> 0,
    w1: (a.w1 & V6_MASK_LUT[base + 1]!) >>> 0,
    w2: (a.w2 & V6_MASK_LUT[base + 2]!) >>> 0,
    w3: (a.w3 & V6_MASK_LUT[base + 3]!) >>> 0,
    kind: 6,
  }
}

/**
 * Computes the broadcast address (last address) of an IPv6 CIDR range.
 * @param cidr - The CIDRv6 range
 * @returns The broadcast address
 */
export function broadcastAddressV6(cidr: CIDRv6): IPv6Addr {
  const base = cidr.prefix << 2
  const a = cidr.addr
  return {
    w0: (a.w0 | ~V6_MASK_LUT[base]!) >>> 0,
    w1: (a.w1 | ~V6_MASK_LUT[base + 1]!) >>> 0,
    w2: (a.w2 | ~V6_MASK_LUT[base + 2]!) >>> 0,
    w3: (a.w3 | ~V6_MASK_LUT[base + 3]!) >>> 0,
    kind: 6,
  }
}

// --- Exports: subnet utilities ---

/**
 * Returns the subnet mask for an IPv4 prefix length.
 * @param prefix - Prefix length (0-32)
 * @returns The uint32 subnet mask
 */
export function subnetMaskV4(prefix: number): number {
  return maskV4LUT[prefix]!
}

/**
 * Converts a subnet mask to its prefix length.
 * @param mask - The uint32 subnet mask (must be contiguous)
 * @returns The prefix length, or null if the mask is not contiguous
 */
export function prefixFromSubnetMask(mask: number): number | null {
  if (mask === 0) return 0
  const inv = (~mask) >>> 0
  if ((inv & (inv + 1)) !== 0) return null
  return Math.clz32(inv)
}

// --- Exports: IP/CIDR routing ---

/**
 * Parses an IP or CIDR string, routing v4/v6 in a single forward scan.
 * On success, the v4 result is in {@link parseIPOrCIDRv4} and v6 result in ipv6RawBuf.
 * @param s - The IP or CIDR string
 * @returns 4 for valid IPv4, 6 for valid IPv6, 0 for invalid
 */
export function parseIPOrCIDR(s: string): number {
  const len = s.length
  const c0 = s.charCodeAt(0)
  if (c0 >= 48 && c0 <= 57) {
    let hasColon = false
    let slashIdx = -1
    for (let i = 1; i < len; i++) {
      const ch = s.charCodeAt(i)
      if (ch === 58) { hasColon = true; break }
      if (ch === 47) { slashIdx = i; break }
    }
    if (!hasColon) {
      if (slashIdx === -1) {
        parseIPOrCIDRv4 = parseIPv4Raw(s, 0, len)
        return parseIPOrCIDRv4 !== -1 ? 4 : 0
      }
      parseIPOrCIDRv4 = parseIPv4Raw(s, 0, slashIdx)
      if (parseIPOrCIDRv4 === -1 || parsePrefixInline(s, slashIdx + 1, len, 32) === -1) return 0
      return 4
    }
  }
  const slashIdx = s.indexOf('/')
  if (slashIdx === -1) return parseIPv6Raw(s, len) ? 6 : 0
  if (!parseIPv6Raw(s, slashIdx) || parsePrefixInline(s, slashIdx + 1, len, 128) === -1) return 0
  return 6
}

/**
 * Constructs an IPv6Addr from the shared ipv6RawBuf after a successful parseIPv6Raw call.
 * @returns The IPv6Addr built from the raw buffer
 */
export function v6AddrFromBuf(): IPv6Addr {
  return { w0: ipv6RawBuf[0]!, w1: ipv6RawBuf[1]!, w2: ipv6RawBuf[2]!, w3: ipv6RawBuf[3]!, kind: 6 }
}
