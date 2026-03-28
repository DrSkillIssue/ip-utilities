export interface IPv4Addr {
  readonly ip: number
  readonly kind: 4
}

export interface IPv6Addr {
  readonly w0: number
  readonly w1: number
  readonly w2: number
  readonly w3: number
  readonly kind: 6
}

export type IPAddr = IPv4Addr | IPv6Addr

export interface CIDRv4 {
  readonly addr: IPv4Addr
  readonly prefix: number
  readonly kind: 4
}

export interface CIDRv6 {
  readonly addr: IPv6Addr
  readonly prefix: number
  readonly kind: 6
}

export type CIDR = CIDRv4 | CIDRv6

export type IPv4RangeName =
  | 'unspecified'
  | 'broadcast'
  | 'multicast'
  | 'linkLocal'
  | 'loopback'
  | 'carrierGradeNat'
  | 'private'
  | 'reserved'
  | 'as112'
  | 'amt'
  | 'benchmarking'
  | 'unicast'

export type IPv6RangeName =
  | 'unspecified'
  | 'linkLocal'
  | 'multicast'
  | 'loopback'
  | 'uniqueLocal'
  | 'ipv4Mapped'
  | 'discard'
  | 'rfc6145'
  | 'rfc6052'
  | '6to4'
  | 'teredo'
  | 'benchmarking'
  | 'amt'
  | 'as112v6'
  | 'deprecated'
  | 'orchid2'
  | 'droneRemoteIdProtocolEntityTags'
  | 'reserved'
  | 'unicast'
