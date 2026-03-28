import { parseIPv4Raw, isIPv4 } from './internal/ipv4.ts'
import { parseIPv6, isIPv6 } from './internal/ipv6.ts'
import { parseIPOrCIDR, parseIPOrCIDRv4, v6AddrFromBuf } from './internal/cidr.ts'
import { ipv4Range, isPrivateIPv4 } from './internal/ipv4-ranges.ts'
import { ipv6Range, isPrivateIPv6 } from './internal/ipv6-ranges.ts'
import type { IPAddr } from './types.ts'

export { parseIPv4, isIPv4, parseIPv4Loose, ipv4ToOctets, ipv4ToString } from './ipv4.ts'
export { parseIPv6, isIPv6, isIPv4Mapped, ipv6ToWords, ipv6ToString, ipv6ToNormalizedString, ipv6ToFixedString, ipv6ToIPv4, ipv6GetZoneId } from './ipv6.ts'
export { ipv4Range, isPrivateIPv4, isLoopbackIPv4, isLinkLocalIPv4, ipv6Range, isPrivateIPv6, isLoopbackIPv6, isLinkLocalIPv6 } from './ranges.ts'
export { parseCIDR, parseCIDRv4, parseCIDRv6, isCIDR, isIPInCIDR, ipInCIDR, ipInCIDRv4, ipInCIDRv6, networkAddressV4, broadcastAddressV4, networkAddressV6, broadcastAddressV6, subnetMaskV4, prefixFromSubnetMask } from './cidr.ts'
export { compareIPs, sortIPs, clearSortCache } from './sort.ts'
export { default as ipRegex, testV4, testV6, testV46 } from './regex.ts'
export type { Options as RegexOptions, ScanResult, IpRegex } from './regex.ts'
export type { IPv4Addr, IPv6Addr, IPAddr, CIDRv4, CIDRv6, CIDR, IPv4RangeName, IPv6RangeName } from './types.ts'

/**
 * Parses an IP address string, auto-detecting IPv4 or IPv6.
 * @param s - The IP address string
 * @returns The parsed address, or null if invalid
 */
export function parseIP(s: string): IPAddr | null {
  if (s.indexOf(':') !== -1) return parseIPv6(s)
  const ip = parseIPv4Raw(s, 0, s.length)
  return ip !== -1 ? { ip, kind: 4 } : null
}

/**
 * Checks whether a string is a valid IPv4 or IPv6 address.
 * @param s - The string to validate
 * @returns True if the string is a valid IP address
 */
export function isIP(s: string): boolean {
  return s.indexOf(':') === -1 ? isIPv4(s) : isIPv6(s)
}

/**
 * Detects the IP version of a string.
 * @param s - The string to check
 * @returns 4 for IPv4, 6 for IPv6, or null if invalid
 */
export function detectIPType(s: string): 4 | 6 | null {
  return s.indexOf(':') === -1
    ? (isIPv4(s) ? 4 : null)
    : (isIPv6(s) ? 6 : null)
}

/**
 * Checks whether a string is a valid IP address or CIDR notation.
 * @param s - The string to validate
 * @returns True if the string is a valid IP or CIDR
 */
export function isIPOrCIDR(s: string): boolean {
  return parseIPOrCIDR(s) !== 0
}

/**
 * Checks whether a string is a valid IP address in a private range.
 * @param s - The IP address string
 * @returns True if the address is valid and private
 */
export function isPrivateIP(s: string): boolean {
  if (s.indexOf(':') === -1) {
    const ip = parseIPv4Raw(s, 0, s.length)
    return ip !== -1 && isPrivateIPv4(ip)
  }
  const v6 = parseIPv6(s)
  return v6 !== null && isPrivateIPv6(v6)
}

/**
 * Checks whether a string is a valid IP or CIDR in a private range.
 * For CIDR input, the address portion is checked.
 * @param s - The IP or CIDR string
 * @returns True if valid and private
 */
export function isPrivateIPOrCIDR(s: string): boolean {
  const kind = parseIPOrCIDR(s)
  if (kind === 4) return isPrivateIPv4(parseIPOrCIDRv4)
  if (kind === 6) return isPrivateIPv6(v6AddrFromBuf())
  return false
}

/**
 * Checks whether a string is a valid IP or CIDR in a globally routable (unicast) range.
 * For CIDR input, the address portion is checked.
 * @param s - The IP or CIDR string
 * @returns True if valid and publicly routable
 */
export function isPublicIPOrCIDR(s: string): boolean {
  const kind = parseIPOrCIDR(s)
  if (kind === 4) return ipv4Range(parseIPOrCIDRv4) === 'unicast'
  if (kind === 6) return ipv6Range(v6AddrFromBuf()) === 'unicast'
  return false
}
