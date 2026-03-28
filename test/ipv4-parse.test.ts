import { describe, it, expect } from 'bun:test'
import { parseIPv4, isIPv4, parseIPv4Loose, ipv4ToString, ipv4ToOctets } from '../src/ipv4.ts'
import { V4_VALID, V4_INVALID } from './fixtures.ts'

describe('parseIPv4', () => {
  it('parses all valid IPv4 addresses', () => {
    for (const ip of V4_VALID) {
      expect(parseIPv4(ip), `should parse ${ip}`).not.toBeNull()
    }
  })

  it('rejects all invalid IPv4 addresses', () => {
    for (const ip of V4_INVALID) {
      expect(parseIPv4(ip), `should reject ${ip}`).toBeNull()
    }
  })

  it('produces correct uint32 values', () => {
    expect(parseIPv4('0.0.0.0')!.ip).toBe(0)
    expect(parseIPv4('255.255.255.255')!.ip).toBe(0xFFFFFFFF)
    expect(parseIPv4('192.168.1.1')!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
    expect(parseIPv4('10.0.0.1')!.ip).toBe((10 << 24 | 1) >>> 0)
    expect(parseIPv4('127.0.0.1')!.ip).toBe((127 << 24 | 1) >>> 0)
  })

  it('sets kind to 4', () => {
    expect(parseIPv4('1.2.3.4')!.kind).toBe(4)
  })

  it('rejects leading zeros', () => {
    expect(parseIPv4('01.01.01.01')).toBeNull()
    expect(parseIPv4('1.2.3.04')).toBeNull()
    expect(parseIPv4('192.168.01.1')).toBeNull()
  })

  it('rejects out of range octets', () => {
    expect(parseIPv4('256.1.1.1')).toBeNull()
    expect(parseIPv4('1.256.1.1')).toBeNull()
    expect(parseIPv4('1.1.256.1')).toBeNull()
    expect(parseIPv4('1.1.1.256')).toBeNull()
  })

  it('rejects wrong number of octets', () => {
    expect(parseIPv4('1.2.3')).toBeNull()
    expect(parseIPv4('1.2.3.4.5')).toBeNull()
  })

  it('rejects non-numeric', () => {
    expect(parseIPv4('a.b.c.d')).toBeNull()
    expect(parseIPv4('1.2.3.x')).toBeNull()
  })

  it('rejects too short / too long', () => {
    expect(parseIPv4('1.2.3')).toBeNull()
    expect(parseIPv4('1234.1234.1234.1234')).toBeNull()
  })
})

describe('isIPv4', () => {
  it('returns true for valid', () => {
    for (const ip of V4_VALID) {
      expect(isIPv4(ip), `should be valid: ${ip}`).toBe(true)
    }
  })

  it('returns false for invalid', () => {
    for (const ip of V4_INVALID) {
      expect(isIPv4(ip), `should be invalid: ${ip}`).toBe(false)
    }
  })
})

describe('ipv4ToString', () => {
  it('roundtrips correctly', () => {
    for (const ip of V4_VALID) {
      const parsed = parseIPv4(ip)
      if (parsed) {
        expect(ipv4ToString(parsed.ip)).toBe(ip)
      }
    }
  })
})

describe('ipv4ToOctets', () => {
  it('returns correct octets', () => {
    expect(ipv4ToOctets((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)).toEqual([192, 168, 1, 1])
    expect(ipv4ToOctets(0)).toEqual([0, 0, 0, 0])
    expect(ipv4ToOctets(0xFFFFFFFF)).toEqual([255, 255, 255, 255])
  })
})

describe('parseIPv4Loose', () => {
  it('parses standard dotted decimal', () => {
    expect(parseIPv4Loose('192.168.1.1')).not.toBeNull()
    expect(parseIPv4Loose('192.168.1.1')!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
  })

  it('parses hex octets', () => {
    const r = parseIPv4Loose('0xc0.168.1.1')
    expect(r).not.toBeNull()
    expect(r!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
  })

  it('parses octal octets', () => {
    const r = parseIPv4Loose('192.0250.1.1')
    expect(r).not.toBeNull()
    expect(r!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
  })

  it('parses single long value', () => {
    const r = parseIPv4Loose('3232235777')
    expect(r).not.toBeNull()
    expect(r!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
  })

  it('parses hex long value', () => {
    const r = parseIPv4Loose('0xc0a80101')
    expect(r).not.toBeNull()
    expect(r!.ip).toBe((192 << 24 | 168 << 16 | 1 << 8 | 1) >>> 0)
  })

  it('parses two-part notation', () => {
    const r = parseIPv4Loose('127.66051')
    expect(r).not.toBeNull()
    expect(ipv4ToOctets(r!.ip)).toEqual([127, 1, 2, 3])
  })

  it('parses three-part notation', () => {
    const r = parseIPv4Loose('127.42.258')
    expect(r).not.toBeNull()
    expect(ipv4ToOctets(r!.ip)).toEqual([127, 42, 1, 2])
  })

  it('rejects invalid octal', () => {
    expect(parseIPv4Loose('10.048.1.1')).toBeNull()
  })

  it('rejects out of range', () => {
    expect(parseIPv4Loose('8.0x1ffffff')).toBeNull()
  })
})
