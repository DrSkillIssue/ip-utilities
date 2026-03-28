import { describe, it, expect } from 'bun:test'
import { parseCIDRv4, parseCIDRv6, parseCIDR, isCIDR, ipInCIDRv4, ipInCIDRv6, isIPInCIDR, networkAddressV4, broadcastAddressV4, subnetMaskV4, prefixFromSubnetMask } from '../src/cidr.ts'
import { parseIPv4, ipv4ToString } from '../src/ipv4.ts'
import { parseIPv6 } from '../src/ipv6.ts'

describe('parseCIDRv4', () => {
  it('parses valid CIDR', () => {
    const r = parseCIDRv4('192.168.1.0/24')!
    expect(r).not.toBeNull()
    expect(r.prefix).toBe(24)
    expect(r.addr.ip).toBe(parseIPv4('192.168.1.0')!.ip)
  })

  it('rejects invalid', () => {
    expect(parseCIDRv4('192.168.1.0')).toBeNull()
    expect(parseCIDRv4('192.168.1.0/33')).toBeNull()
    expect(parseCIDRv4('192.168.1.0/-1')).toBeNull()
    expect(parseCIDRv4('192.168.1.0/abc')).toBeNull()
    expect(parseCIDRv4('999.168.1.0/24')).toBeNull()
  })

  it('rejects leading zeros in prefix', () => {
    expect(parseCIDRv4('10.0.0.0/08')).toBeNull()
  })
})

describe('parseCIDRv6', () => {
  it('parses valid CIDR', () => {
    const r = parseCIDRv6('2001:db8::/32')!
    expect(r).not.toBeNull()
    expect(r.prefix).toBe(32)
  })

  it('rejects invalid', () => {
    expect(parseCIDRv6('2001:db8::')).toBeNull()
    expect(parseCIDRv6('2001:db8::/129')).toBeNull()
  })
})

describe('parseCIDR', () => {
  it('parses v4', () => {
    const r = parseCIDR('10.0.0.0/8')!
    expect('ip' in r.addr).toBe(true)
  })

  it('parses v6', () => {
    const r = parseCIDR('::1/128')!
    expect('w0' in r.addr).toBe(true)
  })
})

describe('isCIDR', () => {
  it('valid', () => {
    expect(isCIDR('192.168.1.1/24')).toBe(true)
    expect(isCIDR('2001:db8::/32')).toBe(true)
  })

  it('invalid', () => {
    expect(isCIDR('10.5.0.1')).toBe(false)
    expect(isCIDR('0.0.0.0/-1')).toBe(false)
  })
})

describe('ipInCIDRv4', () => {
  it('matches within /0', () => {
    const cidr = parseCIDRv4('0.0.0.0/0')!
    expect(ipInCIDRv4(parseIPv4('10.5.0.1')!, cidr)).toBe(true)
  })

  it('matches within /8', () => {
    const cidr = parseCIDRv4('10.0.0.0/8')!
    expect(ipInCIDRv4(parseIPv4('10.5.0.1')!, cidr)).toBe(true)
    expect(ipInCIDRv4(parseIPv4('11.0.0.0')!, cidr)).toBe(false)
  })

  it('matches within /16', () => {
    const cidr = parseCIDRv4('10.5.0.0/16')!
    expect(ipInCIDRv4(parseIPv4('10.5.0.1')!, cidr)).toBe(true)
    expect(ipInCIDRv4(parseIPv4('10.4.0.1')!, cidr)).toBe(false)
  })

  it('matches within /15', () => {
    const cidr = parseCIDRv4('10.4.5.0/15')!
    expect(ipInCIDRv4(parseIPv4('10.5.0.1')!, cidr)).toBe(true)
  })

  it('matches /32 exactly', () => {
    const cidr = parseCIDRv4('10.5.0.1/32')!
    expect(ipInCIDRv4(parseIPv4('10.5.0.1')!, cidr)).toBe(true)
    expect(ipInCIDRv4(parseIPv4('10.5.0.2')!, cidr)).toBe(false)
  })
})

describe('ipInCIDRv6', () => {
  it('matches within /64', () => {
    const cidr = parseCIDRv6('2001:db8::/32')!
    const ip = parseIPv6('2001:db8::1')!
    expect(ipInCIDRv6(ip, cidr)).toBe(true)
  })

  it('rejects outside', () => {
    const cidr = parseCIDRv6('2001:db8::/32')!
    const ip = parseIPv6('2001:db9::1')!
    expect(ipInCIDRv6(ip, cidr)).toBe(false)
  })

  it('matches /128', () => {
    const cidr = parseCIDRv6('::1/128')!
    expect(ipInCIDRv6(parseIPv6('::1')!, cidr)).toBe(true)
    expect(ipInCIDRv6(parseIPv6('::2')!, cidr)).toBe(false)
  })
})

describe('isIPInCIDR', () => {
  it('string convenience', () => {
    expect(isIPInCIDR('10.5.0.1', '10.0.0.0/8')).toBe(true)
    expect(isIPInCIDR('11.0.0.1', '10.0.0.0/8')).toBe(false)
  })

  it('cross-type returns false', () => {
    expect(isIPInCIDR('10.5.0.1', '::1/128')).toBe(false)
  })
})

describe('networkAddressV4', () => {
  it('/24', () => {
    const cidr = parseCIDRv4('192.168.1.100/24')!
    expect(ipv4ToString(networkAddressV4(cidr).ip)).toBe('192.168.1.0')
  })

  it('/16', () => {
    const cidr = parseCIDRv4('172.16.5.10/16')!
    expect(ipv4ToString(networkAddressV4(cidr).ip)).toBe('172.16.0.0')
  })
})

describe('broadcastAddressV4', () => {
  it('/24', () => {
    const cidr = parseCIDRv4('192.168.1.100/24')!
    expect(ipv4ToString(broadcastAddressV4(cidr).ip)).toBe('192.168.1.255')
  })

  it('/16', () => {
    const cidr = parseCIDRv4('172.16.5.10/16')!
    expect(ipv4ToString(broadcastAddressV4(cidr).ip)).toBe('172.16.255.255')
  })
})

describe('subnetMaskV4', () => {
  it('/24', () => expect(subnetMaskV4(24)).toBe(0xFFFFFF00))
  it('/16', () => expect(subnetMaskV4(16)).toBe(0xFFFF0000))
  it('/8', () => expect(subnetMaskV4(8)).toBe(0xFF000000))
  it('/32', () => expect(subnetMaskV4(32)).toBe(0xFFFFFFFF))
  it('/0', () => expect(subnetMaskV4(0)).toBe(0))
})

describe('prefixFromSubnetMask', () => {
  it('255.255.255.0 -> 24', () => expect(prefixFromSubnetMask(0xFFFFFF00)).toBe(24))
  it('255.255.0.0 -> 16', () => expect(prefixFromSubnetMask(0xFFFF0000)).toBe(16))
  it('255.0.0.0 -> 8', () => expect(prefixFromSubnetMask(0xFF000000)).toBe(8))
  it('0.0.0.0 -> 0', () => expect(prefixFromSubnetMask(0)).toBe(0))
  it('invalid mask -> null', () => expect(prefixFromSubnetMask(0xFF00FF00)).toBeNull())
})
