import Papa from 'papaparse'
import { ensure } from './check.ts'

export const MAX_FILE = 2_500_000

// Keep small tasks readable, but don't let indentation make a large task impossible to reopen.
export function exportJSON(data:unknown):string {
  const pretty=JSON.stringify(data,null,2)
  return new TextEncoder().encode(pretty).length>MAX_FILE ? JSON.stringify(data) : pretty
}

export function readRows(content: string, limit = 5000): string[][] {
  ensure(content.length <= MAX_FILE, '文件过大，请将内容控制在 2.5 MB 内')
  // Do not trim trailing tabs: Excel uses them for blank fields on the last row.
  const raw = content.replace(/^\ufeff/, '')
  ensure(raw.trim().length, '文件内容为空')
  const result = Papa.parse<string[]>(raw, {
    delimitersToGuess: [',', '\t', ';'], skipEmptyLines: 'greedy', preview: limit + 2
  })
  const err = result.errors[0]
  ensure(!err, '表格无法解析，请使用逗号、分号或制表符分隔，并检查双引号')
  ensure(result.data.length <= limit + 1, '最多可导入 ' + limit + ' 行数据')
  ensure(result.data.length >= 2, '除表头外，至少需要一行数据')
  return result.data.map(r => r.map(c => c.trim()))
}

export function csvText(rows: (string | number | null)[][]): string {
  return '\ufeff' + Papa.unparse(rows, { newline: '\r\n', escapeFormulae: true }) + '\r\n'
}

export function checkHeader(header: string[], expected: string[]) {
  ensure(header.length === expected.length && expected.every((v, i) => header[i] === v),
    '表头需依次为「' + expected.join('、') + '」')
}

export function readFile(file: File): Promise<string> {
  ensure(file.size <= MAX_FILE, '文件超过 2.5 MB，请拆分后再导入')
  return file.arrayBuffer().then(bytes => {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    catch { return new TextDecoder('gb18030', { fatal: true }).decode(bytes) }
  })
}
