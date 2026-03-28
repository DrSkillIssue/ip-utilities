import { describe, it, expect } from 'bun:test'
import { ipv4Range, isPrivateIPv4, isLoopbackIPv4, isLinkLocalIPv4 } from '../src/ranges.ts'
import { parseIPv4 } from '../src/ipv4.ts'
import { V4_RANGES } from './fixtures.ts'

function ip(s: string): number {
  return parseIPv4(s)!.ip
}

describe('ipv4Range', () => {
  for (const [addr, expected] of V4_RANGES) {
    it(`${addr} -> ${expected}`, () => {
      expect(ipv4Range(ip(addr))).toBe(expected)
    })
  }
})

describe('isPrivateIPv4', () => {
  it('10.x.x.x', () => {
    expect(isPrivateIPv4(ip('10.0.0.1'))).toBe(true)
    expect(isPrivateIPv4(ip('10.255.255.255'))).toBe(true)
  })

  it('172.16-31.x.x', () => {
    expect(isPrivateIPv4(ip('172.16.0.0'))).toBe(true)
    expect(isPrivateIPv4(ip('172.31.255.255'))).toBe(true)
    expect(isPrivateIPv4(ip('172.15.255.255'))).toBe(false)
    expect(isPrivateIPv4(ip('172.32.0.0'))).toBe(false)
  })

  it('192.168.x.x', () => {
    expect(isPrivateIPv4(ip('192.168.0.1'))).toBe(true)
    expect(isPrivateIPv4(ip('192.168.255.255'))).toBe(true)
  })

  it('public addresses', () => {
    expect(isPrivateIPv4(ip('8.8.8.8'))).toBe(false)
    expect(isPrivateIPv4(ip('1.1.1.1'))).toBe(false)
  })
})

describe('isLoopbackIPv4', () => {
  it('127.x.x.x', () => {
    expect(isLoopbackIPv4(ip('127.0.0.1'))).toBe(true)
    expect(isLoopbackIPv4(ip('127.255.255.255'))).toBe(true)
    expect(isLoopbackIPv4(ip('128.0.0.0'))).toBe(false)
  })
})

describe('isLinkLocalIPv4', () => {
  it('169.254.x.x', () => {
    expect(isLinkLocalIPv4(ip('169.254.0.1'))).toBe(true)
    expect(isLinkLocalIPv4(ip('169.254.255.255'))).toBe(true)
    expect(isLinkLocalIPv4(ip('169.255.0.0'))).toBe(false)
  })
})
