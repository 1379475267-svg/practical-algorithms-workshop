/** Plain-data boundary. No DOM dependency, so the same validation runs under Node and in the UI. */
export function ensure(test: unknown, message: string): asserts test {
  if (!test) throw new Error(message)
}

export function whole(x: unknown, lo: number, hi: number, what: string): number {
  ensure(typeof x === 'number' && Number.isSafeInteger(x) && x >= lo && x <= hi,
    what + '需为 ' + lo + ' 至 ' + hi + ' 之间的整数')
  return x
}

export function label(x: unknown, what: string, max = 24): string {
  ensure(typeof x === 'string' && x.trim() && x.trim().length <= max &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(x),
    what + '需填写 1 至 ' + max + ' 个可见字符')
  return x.trim()
}

export function list(x: unknown, lo: number, hi: number, what: string): unknown[] {
  ensure(Array.isArray(x) && x.length >= lo && x.length <= hi, what + '需有 ' + lo + ' 至 ' + hi + ' 项')
  return x
}

export function record(x: unknown, what = '文件'): Record<string, unknown> {
  ensure(x && typeof x === 'object' && !Array.isArray(x), what + '的格式无法识别')
  return x as Record<string, unknown>
}

export function fieldInt(x: string, lo: number, hi: number, what: string): number {
  ensure(/^\d+$/.test(x.trim()), what + '需要填写非负整数')
  return whole(Number(x), lo, hi, what)
}

export function tupleCompare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : '无法读取数据，请检查文件格式'
}

export function sum(a: number[]): number { return a.reduce((p, v) => p + v, 0) }
