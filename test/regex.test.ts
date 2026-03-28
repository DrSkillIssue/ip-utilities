import { describe, it, expect } from 'bun:test'
import ipRegex, { testV4, testV6, testV46 } from '../src/regex.ts'
import { V4_VALID, V4_INVALID, V6_VALID, V6_INVALID } from './fixtures.ts'

describe('ipRegex exact', () => {
  it('matches all valid v4', () => {
    for (const ip of V4_VALID) {
      expect(ipRegex({ exact: true }).test(ip), `exact match ${ip}`).toBe(true)
    }
  })

  it('rejects all invalid v4', () => {
    for (const ip of V4_INVALID) {
      expect(ipRegex({ exact: true }).test(ip), `exact reject ${ip}`).toBe(false)
    }
  })

  it('matches all valid v6', () => {
    for (const ip of V6_VALID) {
      expect(ipRegex({ exact: true }).test(ip), `exact match ${ip}`).toBe(true)
    }
  })

  it('rejects all invalid v6', () => {
    for (const ip of V6_INVALID) {
      expect(ipRegex({ exact: true }).test(ip), `exact reject ${ip}`).toBe(false)
    }
  })
})

describe('ipRegex.v4', () => {
  it('exact matches valid', () => {
    for (const ip of V4_VALID) {
      expect(ipRegex.v4({ exact: true }).test(ip), `v4 exact ${ip}`).toBe(true)
    }
  })

  it('exact rejects invalid', () => {
    for (const ip of V4_INVALID) {
      expect(ipRegex.v4({ exact: true }).test(ip), `v4 reject ${ip}`).toBe(false)
    }
  })

  it('scans in text', () => {
    for (const ip of V4_VALID) {
      const match = ipRegex.v4().exec(`foo ${ip} bar`)
      expect(match?.[0], `v4 scan ${ip}`).toBe(ip)
    }
  })

  it('matches without boundaries', () => {
    for (const ip of V4_VALID) {
      expect(ipRegex.v4().test(`foo${ip}bar`), `no-boundary ${ip}`).toBe(true)
    }
  })

  it('rejects with boundaries when embedded', () => {
    for (const ip of V4_VALID) {
      expect(ipRegex.v4({ includeBoundaries: true }).test(`foo${ip}bar`), `boundary ${ip}`).toBe(false)
    }
  })
})

describe('ipRegex.v6', () => {
  it('exact matches valid', () => {
    for (const ip of V6_VALID) {
      expect(ipRegex.v6({ exact: true }).test(ip), `v6 exact ${ip}`).toBe(true)
    }
  })

  it('exact rejects invalid', () => {
    for (const ip of V6_INVALID) {
      expect(ipRegex.v6({ exact: true }).test(ip), `v6 reject ${ip}`).toBe(false)
    }
  })

  it('scans in text', () => {
    for (const ip of V6_VALID) {
      const match = ipRegex.v6().exec(`foo ${ip} bar`)
      expect(match?.[0], `v6 scan ${ip}`).toBe(ip)
    }
  })

  it('matches without boundaries', () => {
    for (const ip of V6_VALID) {
      expect(ipRegex.v6().test(`foo${ip}bar`), `no-boundary ${ip}`).toBe(true)
    }
  })

  it('rejects with boundaries when embedded', () => {
    for (const ip of V6_VALID) {
      expect(ipRegex.v6({ includeBoundaries: true }).test(`foo${ip}bar`), `boundary ${ip}`).toBe(false)
    }
  })
})

describe('ipRegex scan extraction', () => {
  it('extracts v4 from mixed text', () => {
    const text = '255.255.255.255 0.0.0.0'
    expect(text.match(ipRegex())).toEqual(['255.255.255.255', '0.0.0.0'])
  })

  it('extracts v6 from mixed text', () => {
    const text = '::1, ::2, ::3-::5'
    expect(text.match(ipRegex())).toEqual(['::1', '::2', '::3', '::5'])
  })
})

describe('testV4 / testV6 / testV46', () => {
  it('testV4 validates', () => {
    expect(testV4('192.168.1.1')).toBe(true)
    expect(testV4('::1')).toBe(false)
    expect(testV4('invalid')).toBe(false)
  })

  it('testV6 validates', () => {
    expect(testV6('::1')).toBe(true)
    expect(testV6('192.168.1.1')).toBe(false)
  })

  it('testV46 validates both', () => {
    expect(testV46('192.168.1.1')).toBe(true)
    expect(testV46('::1')).toBe(true)
    expect(testV46('invalid')).toBe(false)
  })
})

describe('ipRegex boundary tests', () => {
  it('v4 boundary extraction', () => {
    expect(ipRegex().test('0000000192.168.0.200')).toBe(true)
    expect('0000000192.168.0.200'.match(ipRegex())).toEqual(['192.168.0.200'])
    expect(ipRegex({ includeBoundaries: true }).test('0000000192.168.0.200')).toBe(false)
  })

  it('v6 boundary extraction', () => {
    expect(ipRegex().test('02001:0000:1234:0000:0000:C1C0:ABCD:0876')).toBe(true)
    expect('02001:0000:1234:0000:0000:C1C0:ABCD:0876'.match(ipRegex())).toEqual(['2001:0000:1234:0000:0000:C1C0:ABCD:0876'])
    expect(ipRegex({ includeBoundaries: true }).test('02001:0000:1234:0000:0000:C1C0:ABCD:0876')).toBe(false)
  })
})

describe('scanAll', () => {
  it('scanAll finds all IPs', () => {
    const results = ipRegex.scanAll('here 192.168.1.1 and ::1 there')
    expect(results.length).toBe(2)
    expect(results[0]!.value).toBe('192.168.1.1')
    expect(results[1]!.value).toBe('::1')
  })

  it('scanAllV4 finds only v4', () => {
    const results = ipRegex.scanAllV4('here 192.168.1.1 and ::1 there')
    expect(results.length).toBe(1)
    expect(results[0]!.value).toBe('192.168.1.1')
  })

  it('scanAllV6 finds only v6', () => {
    const results = ipRegex.scanAllV6('here 192.168.1.1 and ::1 there')
    expect(results.length).toBe(1)
    expect(results[0]!.value).toBe('::1')
  })

  it('scanAll with boundaries', () => {
    const results = ipRegex.scanAll('foo192.168.1.1bar', { includeBoundaries: true })
    expect(results.length).toBe(0)
  })
})
