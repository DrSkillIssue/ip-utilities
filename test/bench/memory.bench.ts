import { heapStats } from 'bun:jsc'
import ipaddr from 'ipaddr.js'
import { parseIPv4, ipv4ToString } from '../../src/ipv4.ts'
import { parseIPv6, ipv6ToString, ipv6ToFixedString, ipv6ToNormalizedString, isIPv4Mapped, ipv6ToIPv4 } from '../../src/ipv6.ts'
import { ipv4Range } from '../../src/ranges.ts'
import { ipv6Range } from '../../src/ranges.ts'
import { parseCIDRv4, parseCIDRv6, isIPInCIDR } from '../../src/cidr.ts'
import { sortIPs, clearSortCache } from '../../src/sort.ts'
import { isIP } from '../../src/index.ts'

const V4 = ['0.0.0.0', '8.8.8.8', '127.0.0.1', '192.168.1.1', '10.0.0.1', '172.16.0.1', '255.255.255.255', '100.100.100.100', '169.254.1.1', '224.0.0.1']
const V6 = ['::', '::1', 'fe80::1', '2001:db8::1', '2001:0db8:85a3:0000:0000:8a2e:0370:7334', 'ff02::1', '::ffff:192.168.1.1', '2607:f8b0:4004:800::200e', 'fc00::1', '1:2:3:4:5:6:7:8']
const V6_ZONE = ['fe80::1%eth0', 'fe80::2%wlan0', 'fe80::dead:beef%lo', 'fe80::1%25']
const MIXED = [...V4, ...V6]
const SORT_IPS = ['192.168.1.1', '10.0.0.1', '::1', '2001:db8::1', '1.1.1.1', '172.16.0.1', 'fe80::1', '8.8.8.8', '255.255.255.255', '::ffff:10.0.0.1']

// Pre-parsed values for fair toString/range benchmarks
const preParsed4 = V4.map(s => parseIPv4(s)!)
const preParsed6 = V6.map(s => parseIPv6(s)!)
const ipaddrParsed4 = V4.map(s => ipaddr.IPv4.parse(s))
const ipaddrParsed6 = V6.map(s => ipaddr.IPv6.parse(s))
const parsed6 = parseIPv6('2001:db8::1')!
const ipaddr6 = ipaddr.IPv6.parse('2001:db8::1')

const ITERATIONS = 50_000

// Sink to prevent DCE — accumulated across all measure() calls
let _sinkN = 0
let _sinkS = ''
let _sinkB = false
let _sinkO: any = null

interface MemResult {
  heapUsed: number
  objectCount: number
  gcCollected: number
}

function measure(label: string, fn: () => void): MemResult {
  // Warmup: 2000 iterations to ensure JIT compilation through all tiers
  for (let i = 0; i < 2000; i++) fn()

  // Double-GC to collect across all generations
  Bun.gc(true)
  Bun.gc(true)
  const before = heapStats()
  const heapBefore = before.heapSize
  const objBefore = before.objectCount

  for (let i = 0; i < ITERATIONS; i++) fn()

  const afterNoGC = heapStats()
  const heapPeak = afterNoGC.heapSize
  const objAfter = afterNoGC.objectCount

  Bun.gc(true)
  Bun.gc(true)
  const after = heapStats()
  const heapAfter = after.heapSize

  return {
    heapUsed: heapPeak - heapBefore,
    objectCount: objAfter - objBefore,
    gcCollected: heapPeak - heapAfter,
  }
}

function fmt(bytes: number): string {
  if (Math.abs(bytes) < 1024) return `${bytes} B`
  if (Math.abs(bytes) < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function fmtNum(n: number): string {
  return n.toLocaleString()
}

console.log(`\n${'='.repeat(90)}`)
console.log(`  MEMORY & GC BENCHMARK — ${ITERATIONS.toLocaleString()} iterations per operation`)
console.log(`${'='.repeat(90)}\n`)

// ── IPv4 Parse ───────────────────────────────────────────────────────────────

const v4ParseOurs = measure('ip-utilities: parseIPv4', () => {
  for (const ip of V4) _sinkO = parseIPv4(ip)
})
const v4ParseTheirs = measure('ipaddr.js: IPv4.parse', () => {
  for (const ip of V4) _sinkO = ipaddr.IPv4.parse(ip)
})

console.log('── IPv4 Parse (10 addrs × 50K) ─────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v4ParseOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v4ParseOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v4ParseOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v4ParseTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v4ParseTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v4ParseTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 Parse ───────────────────────────────────────────────────────────────

const v6ParseOurs = measure('ip-utilities: parseIPv6', () => {
  for (const ip of V6) _sinkO = parseIPv6(ip)
})
const v6ParseTheirs = measure('ipaddr.js: IPv6.parse', () => {
  for (const ip of V6) _sinkO = ipaddr.IPv6.parse(ip)
})

console.log('── IPv6 Parse (10 addrs × 50K) ─────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6ParseOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6ParseOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6ParseOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6ParseTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6ParseTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6ParseTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 Parse with zone IDs ────────────────────────────────────────────────

const v6ZoneOurs = measure('ip-utilities: parseIPv6 (zone)', () => {
  for (const ip of V6_ZONE) _sinkO = parseIPv6(ip)
})
const v6ZoneTheirs = measure('ipaddr.js: IPv6.parse (zone)', () => {
  for (const ip of V6_ZONE) _sinkO = ipaddr.IPv6.parse(ip)
})

console.log('── IPv6 Parse w/ Zone IDs (4 addrs × 50K) ─────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6ZoneOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6ZoneOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6ZoneOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6ZoneTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6ZoneTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6ZoneTheirs.gcCollected).padStart(10)}`)
console.log()

// ── isValid (mixed) ──────────────────────────────────────────────────────────

const validOurs = measure('ip-utilities: isIP', () => {
  for (const ip of MIXED) _sinkB = isIP(ip) !== _sinkB
})
const validTheirs = measure('ipaddr.js: isValid', () => {
  for (const ip of MIXED) _sinkB = ipaddr.isValid(ip) !== _sinkB
})

console.log('── isValid (20 mixed × 50K) ────────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(validOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(validOurs.objectCount).padStart(10)} │ GC freed: ${fmt(validOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(validTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(validTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(validTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv4 Range (pre-parsed, fair) ────────────────────────────────────────────

const rangeOurs = measure('ip-utilities: ipv4Range', () => {
  for (let i = 0; i < preParsed4.length; i++) _sinkS = ipv4Range(preParsed4[i]!.ip)
})
const rangeTheirs = measure('ipaddr.js: IPv4.range', () => {
  for (let i = 0; i < ipaddrParsed4.length; i++) _sinkS = ipaddrParsed4[i]!.range()
})

console.log('── IPv4 Range (10 pre-parsed × 50K) ───────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(rangeOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(rangeOurs.objectCount).padStart(10)} │ GC freed: ${fmt(rangeOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(rangeTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(rangeTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(rangeTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 Range (pre-parsed, fair) ────────────────────────────────────────────

const v6RangeOurs = measure('ip-utilities: ipv6Range', () => {
  for (let i = 0; i < preParsed6.length; i++) _sinkS = ipv6Range(preParsed6[i]!)
})
const v6RangeTheirs = measure('ipaddr.js: IPv6.range', () => {
  for (let i = 0; i < ipaddrParsed6.length; i++) _sinkS = ipaddrParsed6[i]!.range()
})

console.log('── IPv6 Range (10 pre-parsed × 50K) ───────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6RangeOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6RangeOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6RangeOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6RangeTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6RangeTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6RangeTheirs.gcCollected).padStart(10)}`)
console.log()

// ── CIDR Match ───────────────────────────────────────────────────────────────

const cidrOurs = measure('ip-utilities: isIPInCIDR', () => {
  _sinkB = isIPInCIDR('10.5.0.1', '10.0.0.0/8') !== _sinkB
})
const cidrTheirs = measure('ipaddr.js: parse+match', () => {
  const a = ipaddr.parse('10.5.0.1')
  const c = ipaddr.parseCIDR('10.0.0.0/8')
  _sinkB = a.match(c) !== _sinkB
})

console.log('── CIDR Match (string × 50K) ───────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(cidrOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrOurs.objectCount).padStart(10)} │ GC freed: ${fmt(cidrOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(cidrTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(cidrTheirs.gcCollected).padStart(10)}`)
console.log()

// ── Sort ─────────────────────────────────────────────────────────────────────

const sortOurs = measure('ip-utilities: sortIPs', () => {
  clearSortCache()
  _sinkO = sortIPs([...SORT_IPS])
})

console.log('── Sort (10 mixed × 50K) ───────────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(sortOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(sortOurs.objectCount).padStart(10)} │ GC freed: ${fmt(sortOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ (no sort equivalent)`)
console.log()

// ── IPv4 toString (pre-parsed, fair) ─────────────────────────────────────────

const v4StrOurs = measure('ip-utilities: ipv4ToString', () => {
  _sinkS = ipv4ToString(0xC0A80101)
})
const v4StrTheirs = measure('ipaddr.js: IPv4.toString', () => {
  _sinkS = ipaddrParsed4[3]!.toString()
})

console.log('── IPv4 toString (pre-parsed × 50K) ──────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v4StrOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v4StrOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v4StrOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v4StrTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v4StrTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v4StrTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 toString compressed (pre-parsed, fair) ─────────────────────────────

const v6StrOurs = measure('ip-utilities: ipv6ToString', () => {
  _sinkS = ipv6ToString(parsed6)
})
const v6StrTheirs = measure('ipaddr.js: IPv6.toRFC5952String', () => {
  _sinkS = ipaddr6.toRFC5952String()
})

console.log('── IPv6 toString compressed (pre-parsed × 50K) ───────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6StrOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6StrOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6StrOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6StrTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6StrTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6StrTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 toNormalizedString (pre-parsed, fair) ──────────────────────────────

const v6NormOurs = measure('ip-utilities: ipv6ToNormalizedString', () => {
  _sinkS = ipv6ToNormalizedString(parsed6)
})
const v6NormTheirs = measure('ipaddr.js: IPv6.toNormalizedString', () => {
  _sinkS = ipaddr6.toNormalizedString()
})

console.log('── IPv6 toNormalizedString (pre-parsed × 50K) ────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6NormOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6NormOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6NormOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6NormTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6NormTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6NormTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv6 toFixedString (pre-parsed, fair) ───────────────────────────────────

const v6FixOurs = measure('ip-utilities: ipv6ToFixedString', () => {
  _sinkS = ipv6ToFixedString(parsed6)
})
const v6FixTheirs = measure('ipaddr.js: IPv6.toFixedLengthString', () => {
  // @ts-expect-error ipaddr.js types missing toFixedLengthString
  _sinkS = ipaddr6.toFixedLengthString()
})

console.log('── IPv6 toFixedString (pre-parsed × 50K) ─────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(v6FixOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6FixOurs.objectCount).padStart(10)} │ GC freed: ${fmt(v6FixOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(v6FixTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(v6FixTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(v6FixTheirs.gcCollected).padStart(10)}`)
console.log()

// ── IPv4-mapped conversion (pre-parsed) ─────────────────────────────────────

const mappedParsed = parseIPv6('::ffff:192.168.1.1')!
const mappedIpaddr = ipaddr.IPv6.parse('::ffff:192.168.1.1')

const mappedOurs = measure('ip-utilities: isIPv4Mapped+ipv6ToIPv4', () => {
  if (isIPv4Mapped(mappedParsed)) _sinkN += ipv6ToIPv4(mappedParsed)
})
const mappedTheirs = measure('ipaddr.js: isIPv4MappedAddress+toIPv4Address', () => {
  if (mappedIpaddr.isIPv4MappedAddress()) _sinkO = mappedIpaddr.toIPv4Address()
})

console.log('── IPv4-mapped conversion (pre-parsed × 50K) ─────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(mappedOurs.heapUsed).padStart(10)} │ objects: ${fmtNum(mappedOurs.objectCount).padStart(10)} │ GC freed: ${fmt(mappedOurs.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(mappedTheirs.heapUsed).padStart(10)} │ objects: ${fmtNum(mappedTheirs.objectCount).padStart(10)} │ GC freed: ${fmt(mappedTheirs.gcCollected).padStart(10)}`)
console.log()

// ── CIDR Parse ──────────────────────────────────────────────────────────────

const cidrParseOurs4 = measure('ip-utilities: parseCIDRv4', () => {
  _sinkO = parseCIDRv4('192.168.1.0/24')
})
const cidrParseTheirs4 = measure('ipaddr.js: parseCIDR (v4)', () => {
  _sinkO = ipaddr.parseCIDR('192.168.1.0/24')
})

console.log('── CIDR Parse v4 (× 50K) ─────────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(cidrParseOurs4.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrParseOurs4.objectCount).padStart(10)} │ GC freed: ${fmt(cidrParseOurs4.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(cidrParseTheirs4.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrParseTheirs4.objectCount).padStart(10)} │ GC freed: ${fmt(cidrParseTheirs4.gcCollected).padStart(10)}`)
console.log()

const cidrParseOurs6 = measure('ip-utilities: parseCIDRv6', () => {
  _sinkO = parseCIDRv6('2001:db8::/32')
})
const cidrParseTheirs6 = measure('ipaddr.js: parseCIDR (v6)', () => {
  _sinkO = ipaddr.parseCIDR('2001:db8::/32')
})

console.log('── CIDR Parse v6 (× 50K) ─────────────────────────────────────────────────')
console.log(`  ip-utilities │ heap: ${fmt(cidrParseOurs6.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrParseOurs6.objectCount).padStart(10)} │ GC freed: ${fmt(cidrParseOurs6.gcCollected).padStart(10)}`)
console.log(`  ipaddr.js    │ heap: ${fmt(cidrParseTheirs6.heapUsed).padStart(10)} │ objects: ${fmtNum(cidrParseTheirs6.objectCount).padStart(10)} │ GC freed: ${fmt(cidrParseTheirs6.gcCollected).padStart(10)}`)

console.log(`\n${'='.repeat(90)}\n`)

// Read sinks to prevent global DCE
if (_sinkN === Infinity && _sinkS === '__impossible__' && _sinkB && _sinkO === null)
  console.log('unreachable')
