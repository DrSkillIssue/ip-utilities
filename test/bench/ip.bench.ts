import { bench, summary, run } from 'mitata'
import ipaddr from 'ipaddr.js'
import { parseIPv4, parseIPv4Loose, isIPv4, ipv4ToString, ipv4ToOctets } from '../../src/ipv4.ts'
import { parseIPv6, isIPv6, ipv6ToString, ipv6ToFixedString, ipv6ToNormalizedString, isIPv4Mapped, ipv6ToIPv4 } from '../../src/ipv6.ts'
import { ipv4Range, isPrivateIPv4 } from '../../src/ranges.ts'
import { ipv6Range, isPrivateIPv6 } from '../../src/ranges.ts'
import { parseCIDRv4, parseCIDRv6, ipInCIDRv4, isIPInCIDR } from '../../src/cidr.ts'
import { compareIPs, sortIPs, clearSortCache } from '../../src/sort.ts'
import { parseIP, isIP, isPrivateIP } from '../../src/index.ts'

// Sink to prevent dead-code elimination — accumulates into a global that is
// read after `run()` completes, so the JIT cannot prove calls are side-effect-free.
let _sinkN = 0
let _sinkS = ''
let _sinkB = false
let _sinkO: any = null
function sinkNum(v: number) { _sinkN += v }
function sinkStr(v: string) { _sinkS = v }
function sinkBool(v: boolean) { _sinkB = v !== _sinkB }
function sinkObj(v: any) { _sinkO = v }

const V4_SAMPLES = [
  '0.0.0.0', '8.8.8.8', '127.0.0.1', '192.168.1.1', '10.0.0.1',
  '172.16.0.1', '255.255.255.255', '100.100.100.100', '169.254.1.1', '224.0.0.1',
]

const V6_SAMPLES = [
  '::', '::1', 'fe80::1', '2001:db8::1', '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
  'ff02::1', '::ffff:192.168.1.1', '2607:f8b0:4004:800::200e', 'fc00::1', '1:2:3:4:5:6:7:8',
]

const V6_ZONE_SAMPLES = [
  'fe80::1%eth0', 'fe80::2%wlan0', 'fe80::dead:beef%lo', 'fe80::1%25',
]

const V4_INVALID = ['999.999.999.999', 'abc', '1.2.3', '256.1.1.1', '']
const V6_INVALID = ['1:', ':1', '12345::6:7:8', '1::2::3', 'not-an-ip']

const MIXED_SAMPLES = [...V4_SAMPLES, ...V6_SAMPLES]

const SORT_IPS_10 = [
  '192.168.1.1', '10.0.0.1', '::1', '2001:db8::1', '1.1.1.1',
  '172.16.0.1', 'fe80::1', '8.8.8.8', '255.255.255.255', '::ffff:10.0.0.1',
]

// Larger sort input for realistic workload benchmarking
const SORT_IPS_100: string[] = []
for (let i = 0; i < 10; i++) {
  for (const ip of SORT_IPS_10) SORT_IPS_100.push(ip)
}

// Pre-parsed values used by both sides where fair
const parsed4 = parseIPv4('192.168.1.1')!
const parsed6 = parseIPv6('2001:db8::1')!
const parsedMapped = parseIPv6('::ffff:192.168.1.1')!
const cidr4 = parseCIDRv4('10.0.0.0/8')!

const ipaddr4 = ipaddr.IPv4.parse('192.168.1.1')
const ipaddr6 = ipaddr.IPv6.parse('2001:db8::1')
const ipaddrMapped = ipaddr.IPv6.parse('::ffff:192.168.1.1')
const ipaddrCidr4 = ipaddr.parseCIDR('10.0.0.0/8')

// Pre-parsed arrays for range benchmarks
const preParsed4 = V4_SAMPLES.map(s => parseIPv4(s)!)
const preParsed6 = V6_SAMPLES.map(s => parseIPv6(s)!)
const ipaddrParsed4 = V4_SAMPLES.map(s => ipaddr.IPv4.parse(s))
const ipaddrParsed6 = V6_SAMPLES.map(s => ipaddr.IPv6.parse(s))

// ipaddr.js subnetMatch ranges (equivalent to our ipv4Range)
const ipaddrV4Ranges: { [key: string]: [any, number][] } = {
  unspecified: [ipaddr.parseCIDR('0.0.0.0/32')],
  broadcast: [ipaddr.parseCIDR('255.255.255.255/32')],
  multicast: [ipaddr.parseCIDR('224.0.0.0/4')],
  linkLocal: [ipaddr.parseCIDR('169.254.0.0/16')],
  loopback: [ipaddr.parseCIDR('127.0.0.0/8')],
  private: [ipaddr.parseCIDR('10.0.0.0/8'), ipaddr.parseCIDR('172.16.0.0/12'), ipaddr.parseCIDR('192.168.0.0/16')],
  reserved: [ipaddr.parseCIDR('240.0.0.0/4')],
  carrierGradeNat: [ipaddr.parseCIDR('100.64.0.0/10')],
}

// =====================================================================
// HEAD-TO-HEAD: ip-utilities vs ipaddr.js
// =====================================================================

// --- IPv4 Parse ---

summary(() => {
  bench('ip-utilities: parseIPv4 (10 valid)', () => {
    for (let i = 0; i < V4_SAMPLES.length; i++) sinkObj(parseIPv4(V4_SAMPLES[i]!))
  })

  bench('ipaddr.js:   IPv4.parse (10 valid)', () => {
    for (let i = 0; i < V4_SAMPLES.length; i++) sinkObj(ipaddr.IPv4.parse(V4_SAMPLES[i]!))
  })
})

// --- IPv6 Parse ---

summary(() => {
  bench('ip-utilities: parseIPv6 (10 valid)', () => {
    for (let i = 0; i < V6_SAMPLES.length; i++) sinkObj(parseIPv6(V6_SAMPLES[i]!))
  })

  bench('ipaddr.js:   IPv6.parse (10 valid)', () => {
    for (let i = 0; i < V6_SAMPLES.length; i++) sinkObj(ipaddr.IPv6.parse(V6_SAMPLES[i]!))
  })
})

// --- IPv6 Parse with zone IDs ---

summary(() => {
  bench('ip-utilities: parseIPv6 (4 zone IDs)', () => {
    for (let i = 0; i < V6_ZONE_SAMPLES.length; i++) sinkObj(parseIPv6(V6_ZONE_SAMPLES[i]!))
  })

  bench('ipaddr.js:   IPv6.parse (4 zone IDs)', () => {
    for (let i = 0; i < V6_ZONE_SAMPLES.length; i++) sinkObj(ipaddr.IPv6.parse(V6_ZONE_SAMPLES[i]!))
  })
})

// --- isValid ---

summary(() => {
  bench('ip-utilities: isIP (20 mixed)', () => {
    for (let i = 0; i < MIXED_SAMPLES.length; i++) sinkBool(isIP(MIXED_SAMPLES[i]!))
  })

  bench('ipaddr.js:   isValid (20 mixed)', () => {
    for (let i = 0; i < MIXED_SAMPLES.length; i++) sinkBool(ipaddr.isValid(MIXED_SAMPLES[i]!))
  })
})

// --- Parse (unified) ---

summary(() => {
  bench('ip-utilities: parseIP (20 mixed)', () => {
    for (let i = 0; i < MIXED_SAMPLES.length; i++) sinkObj(parseIP(MIXED_SAMPLES[i]!))
  })

  bench('ipaddr.js:   parse (20 mixed)', () => {
    for (let i = 0; i < MIXED_SAMPLES.length; i++) sinkObj(ipaddr.parse(MIXED_SAMPLES[i]!))
  })
})

// --- IPv4 toString (pre-parsed, fair: toString only) ---

summary(() => {
  bench('ip-utilities: ipv4ToString (pre-parsed)', () => {
    sinkStr(ipv4ToString(parsed4.ip))
  })

  bench('ipaddr.js:   IPv4.toString (pre-parsed)', () => {
    sinkStr(ipaddr4.toString())
  })
})

// --- IPv6 toString — RFC 5952 compressed (pre-parsed, fair) ---

summary(() => {
  bench('ip-utilities: ipv6ToString (pre-parsed)', () => {
    sinkStr(ipv6ToString(parsed6))
  })

  bench('ipaddr.js:   IPv6.toRFC5952String (pre-parsed)', () => {
    sinkStr(ipaddr6.toRFC5952String())
  })
})

// --- IPv6 toNormalizedString (pre-parsed, fair) ---

summary(() => {
  bench('ip-utilities: ipv6ToNormalizedString (pre-parsed)', () => {
    sinkStr(ipv6ToNormalizedString(parsed6))
  })

  bench('ipaddr.js:   IPv6.toNormalizedString (pre-parsed)', () => {
    sinkStr(ipaddr6.toNormalizedString())
  })
})

// --- IPv6 toFixedString (pre-parsed, fair) ---

summary(() => {
  bench('ip-utilities: ipv6ToFixedString (pre-parsed)', () => {
    sinkStr(ipv6ToFixedString(parsed6))
  })

  bench('ipaddr.js:   IPv6.toFixedLengthString (pre-parsed)', () => {
    // @ts-expect-error ipaddr.js types missing toFixedLengthString
    sinkStr(ipaddr6.toFixedLengthString())
  })
})

// --- Range Detection (pre-parsed, fair: range only, no parse cost) ---

summary(() => {
  bench('ip-utilities: ipv4Range (10 pre-parsed)', () => {
    for (let i = 0; i < preParsed4.length; i++) sinkStr(ipv4Range(preParsed4[i]!.ip))
  })

  bench('ipaddr.js:   IPv4.range (10 pre-parsed)', () => {
    for (let i = 0; i < ipaddrParsed4.length; i++) sinkStr(ipaddrParsed4[i]!.range())
  })
})

summary(() => {
  bench('ip-utilities: ipv6Range (10 pre-parsed)', () => {
    for (let i = 0; i < preParsed6.length; i++) sinkStr(ipv6Range(preParsed6[i]!))
  })

  bench('ipaddr.js:   IPv6.range (10 pre-parsed)', () => {
    for (let i = 0; i < ipaddrParsed6.length; i++) sinkStr(ipaddrParsed6[i]!.range())
  })
})

// --- Range Detection vs subnetMatch (pre-parsed) ---

summary(() => {
  bench('ip-utilities: ipv4Range (pre-parsed)', () => {
    sinkStr(ipv4Range(parsed4.ip))
  })

  bench('ipaddr.js:   subnetMatch (pre-parsed)', () => {
    sinkStr(ipaddr.subnetMatch(ipaddr4, ipaddrV4Ranges, 'unicast'))
  })
})

// --- CIDR Containment (pre-parsed, fair: both sides pre-parsed) ---

summary(() => {
  bench('ip-utilities: ipInCIDRv4 (pre-parsed)', () => {
    sinkBool(ipInCIDRv4(parsed4, cidr4))
  })

  bench('ipaddr.js:   IPv4.match (pre-parsed)', () => {
    sinkBool(ipaddr4.match(ipaddrCidr4))
  })
})

summary(() => {
  bench('ip-utilities: isIPInCIDR (strings)', () => {
    sinkBool(isIPInCIDR('10.5.0.1', '10.0.0.0/8'))
  })

  bench('ipaddr.js:   parse+match (strings)', () => {
    const addr = ipaddr.parse('10.5.0.1')
    const cidr = ipaddr.parseCIDR('10.0.0.0/8')
    sinkBool(addr.match(cidr))
  })
})

// --- CIDR Parse ---

summary(() => {
  bench('ip-utilities: parseCIDRv4', () => {
    sinkObj(parseCIDRv4('192.168.1.0/24'))
  })

  bench('ipaddr.js:   parseCIDR (v4)', () => {
    sinkObj(ipaddr.parseCIDR('192.168.1.0/24'))
  })

  bench('ip-utilities: parseCIDRv6', () => {
    sinkObj(parseCIDRv6('2001:db8::/32'))
  })

  bench('ipaddr.js:   parseCIDR (v6)', () => {
    sinkObj(ipaddr.parseCIDR('2001:db8::/32'))
  })
})

// --- isValid (invalid inputs) ---

summary(() => {
  bench('ip-utilities: isIPv4 (invalid)', () => {
    for (let i = 0; i < V4_INVALID.length; i++) sinkBool(isIPv4(V4_INVALID[i]!))
  })

  bench('ipaddr.js:   IPv4.isValid (invalid)', () => {
    for (let i = 0; i < V4_INVALID.length; i++) sinkBool(ipaddr.IPv4.isValid(V4_INVALID[i]!))
  })
})

summary(() => {
  bench('ip-utilities: isIPv6 (invalid)', () => {
    for (let i = 0; i < V6_INVALID.length; i++) sinkBool(isIPv6(V6_INVALID[i]!))
  })

  bench('ipaddr.js:   IPv6.isValid (invalid)', () => {
    for (let i = 0; i < V6_INVALID.length; i++) sinkBool(ipaddr.IPv6.isValid(V6_INVALID[i]!))
  })
})

// --- IPv4-mapped IPv6 → IPv4 conversion ---

summary(() => {
  bench('ip-utilities: isIPv4Mapped+ipv6ToIPv4 (pre-parsed)', () => {
    if (isIPv4Mapped(parsedMapped)) sinkNum(ipv6ToIPv4(parsedMapped))
  })

  bench('ipaddr.js:   isIPv4MappedAddress+toIPv4Address (pre-parsed)', () => {
    if (ipaddrMapped.isIPv4MappedAddress()) sinkObj(ipaddrMapped.toIPv4Address())
  })
})

// --- process() (unwrap IPv4-mapped) ---

summary(() => {
  bench('ip-utilities: parseIP+ipv4Mapped check (string)', () => {
    const r = parseIPv6('::ffff:192.168.1.1')
    if (r && isIPv4Mapped(r)) sinkNum(ipv6ToIPv4(r))
  })

  bench('ipaddr.js:   process (string)', () => {
    sinkObj(ipaddr.process('::ffff:192.168.1.1'))
  })
})

// --- fromByteArray ---

summary(() => {
  bench('ip-utilities: parseIPv4 from octets (string)', () => {
    sinkObj(parseIPv4('10.0.0.1'))
  })

  bench('ipaddr.js:   fromByteArray (v4)', () => {
    sinkObj(ipaddr.fromByteArray([10, 0, 0, 1]))
  })
})

// --- toIPv4MappedAddress ---

summary(() => {
  bench('ip-utilities: (no equiv — manual)', () => {
    const ip = parsed4.ip
    const w2 = 0x0000FFFF
    const w3 = ip >>> 0
    sinkNum(w3 + w2)
  })

  bench('ipaddr.js:   IPv4.toIPv4MappedAddress (pre-parsed)', () => {
    sinkObj(ipaddr4.toIPv4MappedAddress())
  })
})

// --- isValidFourPartDecimal vs parseIPv4Loose ---

summary(() => {
  bench('ip-utilities: parseIPv4Loose (decimal)', () => {
    sinkObj(parseIPv4Loose('192.168.1.1'))
  })

  bench('ipaddr.js:   IPv4.isValidFourPartDecimal', () => {
    sinkBool(ipaddr.IPv4.isValidFourPartDecimal('192.168.1.1'))
  })
})

// =====================================================================
// INTERNAL BENCHMARKS (no ipaddr.js comparison)
// =====================================================================

summary(() => {
  bench('compareIPs (v4 vs v4, cached)', () => {
    sinkNum(compareIPs('10.0.0.1', '192.168.1.1'))
  })

  bench('compareIPs (v6 vs v6, cached)', () => {
    sinkNum(compareIPs('::1', '2001:db8::1'))
  })
})

summary(() => {
  bench('sortIPs (10 mixed, cold cache)', () => {
    clearSortCache()
    sinkObj(sortIPs([...SORT_IPS_10]))
  })

  bench('sortIPs (10 mixed, warm cache)', () => {
    sinkObj(sortIPs([...SORT_IPS_10]))
  })
})

summary(() => {
  bench('sortIPs (100 mixed, cold cache)', () => {
    clearSortCache()
    sinkObj(sortIPs([...SORT_IPS_100]))
  })

  bench('sortIPs (100 mixed, warm cache)', () => {
    sinkObj(sortIPs([...SORT_IPS_100]))
  })
})

summary(() => {
  bench('isPrivateIPv4 (3 bit ops)', () => {
    sinkBool(isPrivateIPv4(parsed4.ip))
  })

  bench('isPrivateIP (string, v4)', () => {
    sinkBool(isPrivateIP('192.168.1.1'))
  })

  bench('isPrivateIP (string, v6)', () => {
    sinkBool(isPrivateIP('fc00::1'))
  })
})

summary(() => {
  bench('ipv6ToFixedString', () => {
    sinkStr(ipv6ToFixedString(parsed6))
  })

  bench('ipv6ToNormalizedString', () => {
    sinkStr(ipv6ToNormalizedString(parsed6))
  })

  bench('ipv6ToString (compressed)', () => {
    sinkStr(ipv6ToString(parsed6))
  })
})

summary(() => {
  bench('parseIPv4Loose (decimal)', () => {
    sinkObj(parseIPv4Loose('192.168.1.1'))
  })

  bench('parseIPv4Loose (hex)', () => {
    sinkObj(parseIPv4Loose('0xc0a80101'))
  })

  bench('parseIPv4Loose (octal)', () => {
    sinkObj(parseIPv4Loose('192.0250.1.1'))
  })
})

await run()

// Read sinks to prevent global DCE across the entire benchmark
if (_sinkN === Infinity && _sinkS === '__impossible__' && _sinkB && _sinkO === null)
  console.log('unreachable')
