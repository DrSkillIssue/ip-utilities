const v4 =
  "(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]\\d|\\d)" +
  "(?:\\.(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]\\d|\\d)){3}"

const v6seg = "[a-fA-F\\d]{1,4}"

const v6core = [
  `(?:${v6seg}:){7}(?:${v6seg}|:)`,
  `(?:${v6seg}:){6}(?:${v4}|:${v6seg}|:)`,
  `(?:${v6seg}:){5}(?::${v4}|(?::${v6seg}){1,2}|:)`,
  `(?:${v6seg}:){4}(?:(?::${v6seg}){0,1}:${v4}|(?::${v6seg}){1,3}|:)`,
  `(?:${v6seg}:){3}(?:(?::${v6seg}){0,2}:${v4}|(?::${v6seg}){1,4}|:)`,
  `(?:${v6seg}:){2}(?:(?::${v6seg}){0,3}:${v4}|(?::${v6seg}){1,5}|:)`,
  `(?:${v6seg}:){1}(?:(?::${v6seg}){0,4}:${v4}|(?::${v6seg}){1,6}|:)`,
  `(?::(?:(?::${v6seg}){0,5}:${v4}|(?::${v6seg}){1,7}|:))`,
].join("|")

const v6 = `(?:${v6core})(?:%[0-9a-zA-Z]+)?`

const v4ExactRe = new RegExp(`^${v4}$`)
const v6ExactRe = new RegExp(`^${v6}$`)
const v46ExactRe = new RegExp(`^(?:${v4})$|^(?:${v6})$`)

const WB_START = "(?<=\\s|^)"
const WB_END = "(?=\\s|$)"

const v46ScanRe = new RegExp(`(?:${v4})|(?:${v6})`, "g")
const v46ScanBRe = new RegExp(
  `(?:${WB_START}${v4}${WB_END})|(?:${WB_START}${v6}${WB_END})`,
  "g",
)
const v4ScanRe = new RegExp(v4, "g")
const v4ScanBRe = new RegExp(`${WB_START}${v4}${WB_END}`, "g")
const v6ScanRe = new RegExp(v6, "g")
const v6ScanBRe = new RegExp(`${WB_START}${v6}${WB_END}`, "g")

const candidateRe = /[0-9a-fA-F:][0-9a-fA-F.:_%]{1,48}/g

const MAX_V4_LEN = 15
const MAX_V6_LEN = 50

// Whitespace character bitmap for word-boundary detection
const WS = new Uint8Array(256)
WS[9] = 1; WS[10] = 1; WS[12] = 1; WS[13] = 1; WS[32] = 1

export interface Options {
  readonly exact?: boolean
  readonly includeBoundaries?: boolean
}

export interface ScanResult {
  readonly value: string
  readonly index: number
}

export interface IpRegex {
  (options?: Options): RegExp
  v4(options?: Options): RegExp
  v6(options?: Options): RegExp
  scanAll(input: string, options?: Options): ScanResult[]
  scanAllV4(input: string, options?: Options): ScanResult[]
  scanAllV6(input: string, options?: Options): ScanResult[]
}

/**
 * Tests whether a string is a valid IPv4 address using regex.
 * @param s - The string to test
 * @returns True if the string matches IPv4 format
 */
export function testV4(s: string): boolean {
  return s.length <= MAX_V4_LEN && v4ExactRe.test(s)
}

/**
 * Tests whether a string is a valid IPv6 address using regex.
 * @param s - The string to test
 * @returns True if the string matches IPv6 format
 */
export function testV6(s: string): boolean {
  return s.length <= MAX_V6_LEN && v6ExactRe.test(s)
}

/**
 * Tests whether a string is a valid IPv4 or IPv6 address using regex.
 * @param s - The string to test
 * @returns True if the string matches either format
 */
export function testV46(s: string): boolean {
  return s.length <= MAX_V6_LEN && v46ExactRe.test(s)
}

function createScanner(
  testFn: (s: string) => boolean,
): (input: string, options?: Options) => ScanResult[] {
  return (input, options) => {
    const useBoundaries = options?.includeBoundaries ?? false
    const results: ScanResult[] = []
    const inputLen = input.length
    candidateRe.lastIndex = 0
    let m: RegExpExecArray | null

    while ((m = candidateRe.exec(input)) !== null) {
      const raw = m[0]
      const idx = m.index

      if (useBoundaries) {
        if (idx > 0 && !WS[input.charCodeAt(idx - 1)]) continue
        const afterIdx = idx + raw.length
        if (afterIdx < inputLen && !WS[input.charCodeAt(afterIdx)]) continue
      }

      if (testFn(raw)) {
        results.push({ value: raw, index: idx })
      } else {
        const maxTry = Math.min(raw.length - 1, MAX_V6_LEN)
        for (let len = maxTry; len >= 2; len--) {
          const sub = raw.slice(0, len)
          if (testFn(sub)) {
            results.push({ value: sub, index: idx })
            break
          }
        }
      }
    }

    return results
  }
}

const ipRegex = ((options?: Options): RegExp => {
  if (options?.exact) return v46ExactRe
  const re = options?.includeBoundaries ? v46ScanBRe : v46ScanRe
  re.lastIndex = 0
  return re
}) as IpRegex

ipRegex.v4 = (options?: Options): RegExp => {
  if (options?.exact) return v4ExactRe
  const re = options?.includeBoundaries ? v4ScanBRe : v4ScanRe
  re.lastIndex = 0
  return re
}

ipRegex.v6 = (options?: Options): RegExp => {
  if (options?.exact) return v6ExactRe
  const re = options?.includeBoundaries ? v6ScanBRe : v6ScanRe
  re.lastIndex = 0
  return re
}

ipRegex.scanAll = createScanner(testV46)
ipRegex.scanAllV4 = createScanner(testV4)
ipRegex.scanAllV6 = createScanner(testV6)

export default ipRegex
