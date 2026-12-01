/**
 * 파일 → 표 (브라우저·테스트 공용)
 *   .xlsx/.xls  : SheetJS
 *   HTML(.xls 로 저장된 카드사 파일, 복사해 붙여넣은 표) : 직접 표 읽기
 *   CSV/TSV     : UTF-8 또는 CP949
 */
import * as XLSX from "xlsx";

export type Cell = string | number | Date | null;
export interface Table {
  name: string;
  rows: Cell[][];
  /** 셀 수식 (예전 엑셀 가져오기용) — rows 와 같은 위치 */
  formulas?: (string | null)[][];
}

export class ImportError extends Error {}

export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isOle = (b: Uint8Array) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unent = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT[e.toLowerCase()] ?? m),
  );
const cellText = (html: string) =>
  unent(html.replace(/<br\s*\/?>/gi, " ").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

/** HTML 안의 표들 (가장 안쪽 표 기준) */
export function htmlTables(html: string): Table[] {
  const out: Table[] = [];
  // 안쪽 표부터: <table> … </table> 중 안에 다른 <table 이 없는 것
  const re = /<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const rows: Cell[][] = [];
    for (const tr of m[1].match(/<tr\b[\s\S]*?(?=<tr\b|$)/gi) ?? []) {
      const cells = [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<t[dh]\b|<\/tr>|$)/gi)].map((c) => cellText(c[1].replace(/<\/t[dh]>[\s\S]*$/i, "")));
      if (cells.length) rows.push(cells);
    }
    if (rows.length >= 2) out.push({ name: `표 ${out.length + 1}`, rows });
  }
  return out;
}

export function isSecureMail(text: string) {
  const low = text.toLowerCase();
  return low.includes("cryptojs") || low.includes("uni_func_check_pass") || (text.includes("보안메일") && low.includes('type="password"'));
}

export function readTables(bytes: Uint8Array, fileName = "", opts: { formulas?: boolean } = {}): Table[] {
  if (isZip(bytes) || isOle(bytes)) {
    let wb: XLSX.WorkBook;
    try {
      wb = XLSX.read(bytes, { type: "array", cellDates: true, cellFormula: !!opts.formulas, cellNF: false, dense: false });
    } catch (e) {
      throw new ImportError(`엑셀 파일을 열 수 없어요${(e as Error).message?.includes("password") ? " (암호가 걸린 파일이에요. 엑셀에서 암호를 지우고 저장해 주세요)" : ""}.`);
    }
    return wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      const rows = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
      let formulas: (string | null)[][] | undefined;
      if (opts.formulas && ws["!ref"]) {
        const r = XLSX.utils.decode_range(ws["!ref"]);
        formulas = [];
        for (let y = 0; y <= r.e.r; y++) {
          const row: (string | null)[] = [];
          for (let x = 0; x <= r.e.c; x++) row.push((ws[XLSX.utils.encode_cell({ r: y, c: x })] as XLSX.CellObject | undefined)?.f ?? null);
          formulas.push(row);
        }
      }
      return { name, rows, formulas };
    });
  }
  const text = decodeText(bytes);
  const low = text.slice(0, 400000).toLowerCase();
  if (low.includes("<table") || /^\s*<(!doctype|html|meta)/i.test(text) || /\.html?$/i.test(fileName)) {
    if (isSecureMail(text))
      throw new ImportError("카드사 보안메일(생년월일로 여는 암호 파일)이라 그대로는 읽을 수 없어요. 보안메일을 열어 생년월일을 넣고, 내용이 보이면 전체 선택(Ctrl+A)·복사(Ctrl+C)한 뒤 '붙여넣기' 칸에 붙여넣어 주세요.");
    const t = htmlTables(text);
    if (!t.length) throw new ImportError("파일에서 표를 찾지 못했어요.");
    return t;
  }
  const sample = text.slice(0, 4096);
  const delim = (sample.match(/\t/g)?.length ?? 0) > (sample.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows = parseCsv(text, delim);
  if (rows.length < 2) throw new ImportError("파일 형식을 알 수 없어요. 카드사에서 받은 엑셀(.xlsx/.xls) 또는 .csv 파일을 넣어 주세요.");
  return [{ name: "CSV", rows }];
}

export function parseCsv(text: string, delim = ","): Cell[][] {
  const rows: Cell[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c ?? "").trim()));
}
