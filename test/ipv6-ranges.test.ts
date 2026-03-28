import { describe, it, expect } from 'bun:test'
import { ipv6Range, isPrivateIPv6, isLoopbackIPv6, isLinkLocalIPv6 } from '../src/ranges.ts'
import { parseIPv6 } from '../src/ipv6.ts'
import type { IPv6Addr } from '../src/types.ts'

function addr(s: string): IPv6Addr {
  return parseIPv6(s)!
}

describe('ipv6Range', () => {
  it('::1 -> loopback', () => expect(ipv6Range(addr('::1'))).toBe('loopback'))
  it(':: -> unspecified', () => expect(ipv6Range(addr('::'))).toBe('unspecified'))
  it('fe80::1 -> linkLocal', () => expect(ipv6Range(addr('fe80::1'))).toBe('linkLocal'))
  it('ff02::1 -> multicast', () => expect(ipv6Range(addr('ff02::1'))).toBe('multicast'))
  it('fc00::1 -> uniqueLocal', () => expect(ipv6Range(addr('fc00::1'))).toBe('uniqueLocal'))
  it('fd00::1 -> uniqueLocal', () => expect(ipv6Range(addr('fd00::1'))).toBe('uniqueLocal'))
  it('::ffff:192.168.1.1 -> ipv4Mapped', () => expect(ipv6Range(addr('::ffff:192.168.1.1'))).toBe('ipv4Mapped'))
  it('2001:db8::1 -> reserved', () => expect(ipv6Range(addr('2001:db8::1'))).toBe('reserved'))
  it('2002::1 -> 6to4', () => expect(ipv6Range(addr('2002::1'))).toBe('6to4'))
  it('2001::1 -> teredo', () => expect(ipv6Range(addr('2001::1'))).toBe('teredo'))
  it('2001:2::1 -> benchmarking', () => expect(ipv6Range(addr('2001:2::1'))).toBe('benchmarking'))
  it('2001:3::1 -> amt', () => expect(ipv6Range(addr('2001:3::1'))).toBe('amt'))
  it('2001:10::1 -> deprecated', () => expect(ipv6Range(addr('2001:10::1'))).toBe('deprecated'))
  it('2001:20::1 -> orchid2', () => expect(ipv6Range(addr('2001:20::1'))).toBe('orchid2'))
  it('2607:f8b0:4004:800::200e -> unicast', () => expect(ipv6Range(addr('2607:f8b0:4004:800::200e'))).toBe('unicast'))
})

describe('isPrivateIPv6', () => {
  it('loopback', () => expect(isPrivateIPv6(addr('::1'))).toBe(true))
  it('uniqueLocal fc00', () => expect(isPrivateIPv6(addr('fc00::1'))).toBe(true))
  it('uniqueLocal fd00', () => expect(isPrivateIPv6(addr('fd00::1'))).toBe(true))
  it('multicast', () => expect(isPrivateIPv6(addr('ff02::1'))).toBe(true))
  it('linkLocal', () => expect(isPrivateIPv6(addr('fe80::1'))).toBe(true))
  it('public', () => expect(isPrivateIPv6(addr('2607:f8b0::1'))).toBe(false))
})

describe('isLoopbackIPv6', () => {
  it('::1', () => expect(isLoopbackIPv6(addr('::1'))).toBe(true))
  it('::', () => expect(isLoopbackIPv6(addr('::'))).toBe(false))
})

describe('isLinkLocalIPv6', () => {
  it('fe80::1', () => expect(isLinkLocalIPv6(addr('fe80::1'))).toBe(true))
  it('fe80::ffff', () => expect(isLinkLocalIPv6(addr('fe80::ffff'))).toBe(true))
  it('2001::1', () => expect(isLinkLocalIPv6(addr('2001::1'))).toBe(false))
})
