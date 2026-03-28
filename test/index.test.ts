import { describe, it, expect } from 'bun:test'
import {
  parseIP, isIP, detectIPType,
  isIPOrCIDR, isPrivateIP, isPrivateIPOrCIDR, isPublicIPOrCIDR,
} from '../src/index.ts'

describe('parseIP', () => {
  it('parses IPv4', () => {
    const r = parseIP('192.168.1.1')
    expect(r).not.toBeNull()
    expect(r!.kind).toBe(4)
  })

  it('parses IPv6', () => {
    const r = parseIP('::1')
    expect(r).not.toBeNull()
    expect(r!.kind).toBe(6)
  })

  it('returns null for invalid', () => {
    expect(parseIP('not-an-ip')).toBeNull()
  })
})

describe('isIP', () => {
  it('accepts valid IPv4', () => expect(isIP('10.0.0.1')).toBe(true))
  it('accepts valid IPv6', () => expect(isIP('::1')).toBe(true))
  it('rejects invalid', () => expect(isIP('garbage')).toBe(false))
  it('rejects CIDR', () => expect(isIP('10.0.0.0/8')).toBe(false))
})

describe('detectIPType', () => {
  it('returns 4 for IPv4', () => expect(detectIPType('1.2.3.4')).toBe(4))
  it('returns 6 for IPv6', () => expect(detectIPType('::1')).toBe(6))
  it('returns null for invalid', () => expect(detectIPType('nope')).toBeNull())
})

describe('isIPOrCIDR', () => {
  it('accepts plain IPv4', () => expect(isIPOrCIDR('10.0.0.1')).toBe(true))
  it('accepts plain IPv6', () => expect(isIPOrCIDR('::1')).toBe(true))
  it('accepts CIDRv4', () => expect(isIPOrCIDR('192.168.0.0/24')).toBe(true))
  it('accepts CIDRv6', () => expect(isIPOrCIDR('2001:db8::/32')).toBe(true))
  it('rejects invalid', () => expect(isIPOrCIDR('not-valid')).toBe(false))
  it('rejects bad prefix', () => expect(isIPOrCIDR('10.0.0.0/33')).toBe(false))
  it('rejects slash without prefix', () => expect(isIPOrCIDR('10.0.0.0/')).toBe(false))
  it('rejects leading zero prefix', () => expect(isIPOrCIDR('10.0.0.0/08')).toBe(false))
})

describe('isPrivateIP', () => {
  it('10.x.x.x is private', () => expect(isPrivateIP('10.0.0.1')).toBe(true))
  it('172.16.x.x is private', () => expect(isPrivateIP('172.16.0.1')).toBe(true))
  it('192.168.x.x is private', () => expect(isPrivateIP('192.168.1.1')).toBe(true))
  it('8.8.8.8 is not private', () => expect(isPrivateIP('8.8.8.8')).toBe(false))
  it('::1 is private (loopback)', () => expect(isPrivateIP('::1')).toBe(true))
  it('fc00::1 is private (unique-local)', () => expect(isPrivateIP('fc00::1')).toBe(true))
  it('2001:db8::1 is not private', () => expect(isPrivateIP('2001:db8::1')).toBe(false))
  it('invalid returns false', () => expect(isPrivateIP('nope')).toBe(false))
})

describe('isPrivateIPOrCIDR', () => {
  it('private IPv4 address', () => expect(isPrivateIPOrCIDR('10.0.0.1')).toBe(true))
  it('private IPv4 CIDR', () => expect(isPrivateIPOrCIDR('192.168.0.0/24')).toBe(true))
  it('public IPv4 address', () => expect(isPrivateIPOrCIDR('8.8.8.8')).toBe(false))
  it('public IPv4 CIDR', () => expect(isPrivateIPOrCIDR('8.8.8.0/24')).toBe(false))
  it('private IPv6 address', () => expect(isPrivateIPOrCIDR('fc00::1')).toBe(true))
  it('private IPv6 CIDR', () => expect(isPrivateIPOrCIDR('fc00::/7')).toBe(true))
  it('public IPv6 address', () => expect(isPrivateIPOrCIDR('2001:db8::1')).toBe(false))
  it('invalid returns false', () => expect(isPrivateIPOrCIDR('garbage')).toBe(false))
  it('invalid CIDR returns false', () => expect(isPrivateIPOrCIDR('10.0.0.0/33')).toBe(false))
})

describe('isPublicIPOrCIDR', () => {
  it('public IPv4 address', () => expect(isPublicIPOrCIDR('8.8.8.8')).toBe(true))
  it('public IPv4 CIDR', () => expect(isPublicIPOrCIDR('8.8.8.0/24')).toBe(true))
  it('private IPv4 is not public', () => expect(isPublicIPOrCIDR('10.0.0.1')).toBe(false))
  it('private IPv4 CIDR is not public', () => expect(isPublicIPOrCIDR('192.168.0.0/16')).toBe(false))
  it('loopback is not public', () => expect(isPublicIPOrCIDR('127.0.0.1')).toBe(false))
  it('link-local is not public', () => expect(isPublicIPOrCIDR('169.254.1.1')).toBe(false))
  it('multicast is not public', () => expect(isPublicIPOrCIDR('224.0.0.1')).toBe(false))
  it('public IPv6', () => expect(isPublicIPOrCIDR('2607:f8b0:4004::200e')).toBe(true))
  it('public IPv6 CIDR', () => expect(isPublicIPOrCIDR('2607:f8b0::/32')).toBe(true))
  it('link-local IPv6 is not public', () => expect(isPublicIPOrCIDR('fe80::1')).toBe(false))
  it('loopback IPv6 is not public', () => expect(isPublicIPOrCIDR('::1')).toBe(false))
  it('unique-local IPv6 is not public', () => expect(isPublicIPOrCIDR('fc00::1')).toBe(false))
  it('invalid returns false', () => expect(isPublicIPOrCIDR('garbage')).toBe(false))
  it('invalid CIDR returns false', () => expect(isPublicIPOrCIDR('8.8.8.8/33')).toBe(false))
})
