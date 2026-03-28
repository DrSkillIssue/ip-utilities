import { describe, it, expect, beforeEach } from 'bun:test'
import { compareIPs, sortIPs, clearSortCache } from '../src/sort.ts'

beforeEach(() => clearSortCache())

describe('compareIPs', () => {
  it('v4 before v6', () => {
    expect(compareIPs('1.2.3.4', '::1')).toBeLessThan(0)
  })

  it('v6 after v4', () => {
    expect(compareIPs('::1', '1.2.3.4')).toBeGreaterThan(0)
  })

  it('numeric order within v4', () => {
    expect(compareIPs('1.0.0.0', '2.0.0.0')).toBeLessThan(0)
    expect(compareIPs('10.0.0.1', '10.0.0.2')).toBeLessThan(0)
    expect(compareIPs('192.168.1.1', '192.168.1.1')).toBe(0)
  })

  it('numeric order within v6', () => {
    expect(compareIPs('::1', '::2')).toBeLessThan(0)
    expect(compareIPs('2001:db8::1', '2001:db8::2')).toBeLessThan(0)
    expect(compareIPs('::1', '::1')).toBe(0)
  })

  it('invalid sorts last', () => {
    expect(compareIPs('1.2.3.4', 'invalid')).toBeLessThan(0)
    expect(compareIPs('invalid', '1.2.3.4')).toBeGreaterThan(0)
  })

  it('two invalids sort lexicographically', () => {
    expect(compareIPs('abc', 'def')).toBeLessThan(0)
    expect(compareIPs('def', 'abc')).toBeGreaterThan(0)
  })

  it('CIDR prefix tiebreak', () => {
    expect(compareIPs('10.0.0.0/8', '10.0.0.0/16')).toBeLessThan(0)
    expect(compareIPs('10.0.0.0/16', '10.0.0.0/8')).toBeGreaterThan(0)
  })

  it('non-CIDR treats as /32 or /128', () => {
    expect(compareIPs('10.0.0.0', '10.0.0.0/32')).toBe(0)
  })
})

describe('sortIPs', () => {
  it('sorts mixed v4 and v6', () => {
    const input = ['::1', '10.0.0.1', '192.168.1.1', '2001:db8::1', '1.1.1.1']
    const sorted = sortIPs([...input])
    expect(sorted).toEqual([
      '1.1.1.1',
      '10.0.0.1',
      '192.168.1.1',
      '::1',
      '2001:db8::1',
    ])
  })

  it('sorts v4 numerically', () => {
    const input = ['192.168.1.1', '10.0.0.1', '172.16.0.1', '1.1.1.1']
    expect(sortIPs([...input])).toEqual([
      '1.1.1.1',
      '10.0.0.1',
      '172.16.0.1',
      '192.168.1.1',
    ])
  })

  it('invalid at end', () => {
    const input = ['bad', '10.0.0.1', 'worse']
    expect(sortIPs([...input])).toEqual(['10.0.0.1', 'bad', 'worse'])
  })

  it('pool shrinks after a large sort followed by small sorts', () => {
    const large = Array.from({ length: 500 }, (_, i) => `10.0.${(i >> 8) & 0xFF}.${i & 0xFF}`)
    sortIPs(large)

    // After a large sort, pool is sized for 500 entries.
    // A small sort (< 1/4 of 500) should trigger shrink.
    const small = ['1.1.1.1', '2.2.2.2']
    const result = sortIPs(small)
    expect(result).toEqual(['1.1.1.1', '2.2.2.2'])

    // Verify correctness is maintained after shrink
    const medium = Array.from({ length: 50 }, (_, i) => `192.168.0.${i}`)
    const sorted = sortIPs(medium)
    expect(sorted[0]).toBe('192.168.0.0')
    expect(sorted[49]).toBe('192.168.0.49')
  })

  it('pool grows for larger inputs without corruption', () => {
    const sizes = [5, 100, 10, 200, 3]
    for (const size of sizes) {
      const input = Array.from({ length: size }, (_, i) => `10.0.${(i >> 8) & 0xFF}.${i & 0xFF}`)
      const result = sortIPs(input)
      expect(result.length).toBe(size)
      // Verify sorted order: each element should be <= the next
      for (let i = 1; i < result.length; i++) {
        expect(compareIPs(result[i - 1]!, result[i]!)).toBeLessThanOrEqual(0)
      }
    }
  })

  it('concurrent-style reuse produces correct results', () => {
    // Alternating small and large sorts to stress pool reuse
    for (let round = 0; round < 10; round++) {
      const n = round % 2 === 0 ? 5 : 100
      const input = Array.from({ length: n }, (_, i) => `172.16.${(i >> 8) & 0xFF}.${i & 0xFF}`)
      const result = sortIPs(input)
      expect(result.length).toBe(n)
      for (let i = 1; i < result.length; i++) {
        expect(compareIPs(result[i - 1]!, result[i]!)).toBeLessThanOrEqual(0)
      }
    }
  })
})
