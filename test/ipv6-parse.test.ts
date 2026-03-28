import { describe, it, expect } from 'bun:test'
import { parseIPv6, isIPv6, ipv6ToString, ipv6ToNormalizedString, ipv6ToFixedString, isIPv4Mapped, ipv6ToWords, ipv6GetZoneId } from '../src/ipv6.ts'
import { V6_VALID, V6_INVALID } from './fixtures.ts'

describe('parseIPv6', () => {
  it('parses all valid IPv6 addresses', () => {
    for (const ip of V6_VALID) {
      expect(parseIPv6(ip), `should parse: ${ip}`).not.toBeNull()
    }
  })

  it('rejects all invalid IPv6 addresses', () => {
    for (const ip of V6_INVALID) {
      expect(parseIPv6(ip), `should reject: ${ip}`).toBeNull()
    }
  })

  it('returns object with 4 word properties', () => {
    const r = parseIPv6('::1')!
    expect(r.w0).toBeDefined()
    expect(r.w1).toBeDefined()
    expect(r.w2).toBeDefined()
    expect(r.w3).toBeDefined()
  })

  it('parses :: (all zeros)', () => {
    const r = parseIPv6('::')!
    expect(r.w0).toBe(0)
    expect(r.w1).toBe(0)
    expect(r.w2).toBe(0)
    expect(r.w3).toBe(0)
  })

  it('parses ::1 (loopback)', () => {
    const r = parseIPv6('::1')!
    expect(r.w0).toBe(0)
    expect(r.w1).toBe(0)
    expect(r.w2).toBe(0)
    expect(r.w3).toBe(1)
  })

  it('parses full 8-group address', () => {
    const r = parseIPv6('1:2:3:4:5:6:7:8')!
    const words = ipv6ToWords(r)
    expect(words).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('parses embedded IPv4', () => {
    const r = parseIPv6('::ffff:192.168.1.1')!
    expect(r).not.toBeNull()
    const words = ipv6ToWords(r)
    expect(words[0]).toBe(0)
    expect(words[4]).toBe(0)
    expect(words[5]).toBe(0xffff)
    expect(words[6]).toBe(0xC0A8) // 192 << 8 | 168
    expect(words[7]).toBe(0x0101) // 1 << 8 | 1
  })

  it('parses zone IDs', () => {
    const r = parseIPv6('fe80::7:8%eth0')!
    expect(r).not.toBeNull()
    expect(ipv6GetZoneId(r)).toBe('eth0')
  })

  it('parses zone ID with number', () => {
    const r = parseIPv6('fe80::7:8%1')!
    expect(r).not.toBeNull()
    expect(ipv6GetZoneId(r)).toBe('1')
  })

  it('empty zone ID is empty string', () => {
    const r = parseIPv6('::1')!
    expect(ipv6GetZoneId(r)).toBe('')
  })

  it('parses 6-group + IPv4 transitional form', () => {
    const r = parseIPv6('1:2:3:4:5:6:1.2.3.4')!
    expect(r).not.toBeNull()
    const words = ipv6ToWords(r)
    expect(words).toEqual([1, 2, 3, 4, 5, 6, 0x0102, 0x0304])
  })

  it('parses abbreviated + IPv4', () => {
    const r = parseIPv6('1::1.2.3.4')!
    expect(r).not.toBeNull()
    const words = ipv6ToWords(r)
    expect(words[0]).toBe(1)
    expect(words[6]).toBe(0x0102)
    expect(words[7]).toBe(0x0304)
  })
})

describe('isIPv6', () => {
  it('returns true for valid', () => {
    for (const ip of V6_VALID) {
      expect(isIPv6(ip), `should be valid: ${ip}`).toBe(true)
    }
  })

  it('returns false for invalid', () => {
    for (const ip of V6_INVALID) {
      expect(isIPv6(ip), `should be invalid: ${ip}`).toBe(false)
    }
  })
})

describe('isIPv4Mapped', () => {
  it('detects ::ffff:x.x.x.x', () => {
    const r = parseIPv6('::ffff:192.168.1.1')!
    expect(isIPv4Mapped(r)).toBe(true)
  })

  it('returns false for non-mapped', () => {
    const r = parseIPv6('2001:db8::1')!
    expect(isIPv4Mapped(r)).toBe(false)
  })

  it('returns false for loopback', () => {
    const r = parseIPv6('::1')!
    expect(isIPv4Mapped(r)).toBe(false)
  })
})

describe('ipv6ToString', () => {
  it('compresses :: correctly', () => {
    expect(ipv6ToString(parseIPv6('::1')!)).toBe('::1')
    expect(ipv6ToString(parseIPv6('::')!)).toBe('::')
    expect(ipv6ToString(parseIPv6('1::')!)).toBe('1::')
  })

  it('compresses longest run of zeros', () => {
    const r = parseIPv6('2001:db8:0:0:0:0:0:1')!
    expect(ipv6ToString(r)).toBe('2001:db8::1')
  })

  it('preserves zone ID', () => {
    const r = parseIPv6('fe80::1%eth0')!
    expect(ipv6ToString(r)).toBe('fe80::1%eth0')
  })
})

describe('ipv6ToNormalizedString', () => {
  it('shows all groups without padding', () => {
    const r = parseIPv6('2001:db8::1')!
    expect(ipv6ToNormalizedString(r)).toBe('2001:db8:0:0:0:0:0:1')
  })
})

describe('ipv6ToFixedString', () => {
  it('shows all groups with zero padding', () => {
    const r = parseIPv6('2001:db8::1')!
    expect(ipv6ToFixedString(r)).toBe('2001:0db8:0000:0000:0000:0000:0000:0001')
  })
})
