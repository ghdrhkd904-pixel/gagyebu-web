import { tidy } from "../domain/categorize";
import type { Cell } from "./sheet";

/** '90,000 원' '(1,200)' 12345 → 정수. 글자·빈칸은 null */
export function parseAmount(v: Cell | undefined): number | null {
  if (v == null || typeof v === "boolean") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  if (v instanceof Date) return null;
  let s = tidy(v).replace(/[,원\s]/g, "");
  if (!s) return null;
  const neg = s.startsWith("(") && s.endsWith(")");
  s = s.replace(/^\(|\)$/g, "");
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s));
  return neg ? -n : n;
}

/** 숫자 계산식만 ('-11400*5*4') — 셀 참조가 있으면 null */
export function evalArith(expr: string): number | null {
  const s = expr.replace(/^=/, "").replace(/,/g, "").replace(/\s/g, "");
  if (!/^[-+*/().\d]+$/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];
  const num = (): number => {
    if (peek() === "(") {
      i++;
      const v = add();
      if (peek() !== ")") throw new Error();
      i++;
      return v;
    }
    if (peek() === "-") {
      i++;
      return -num();
    }
    if (peek() === "+") {
      i++;
      return num();
    }
    const m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (!m) throw new Error();
    i += m[0].length;
    return Number(m[0]);
  };
  const mul = (): number => {
    let v = num();
    while (peek() === "*" || peek() === "/") {
      const op = s[i++];
      const r = num();
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const add = (): number => {
    let v = mul();
    while (peek() === "+" || peek() === "-") {
      const op = s[i++];
      const r = mul();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  };
  try {
    const v = add();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
function ymd(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}
function fromDate(v: Date) {
  // SheetJS 날짜는 로컬 자정 기준 — 시간대 때문에 하루 밀리지 않게 반올림
  const t = new Date(v.getTime() + 12 * 3600 * 1000);
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

/**
 * 여러 모양의 날짜 → 'YYYY-MM-DD'.
 * 연도가 없으면(09/02, 8월27일) hint 의 연·월로 짐작: 기준 달과 6달 넘게 차이 나면 앞뒤 해로.
 */
export function parseDate(v: Cell | undefined, hint?: { year: number; month?: number; notAfter?: string }): string | null {
  if (v == null) return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : fromDate(v);
  if (typeof v === "number") {
    if (v >= 19000101 && v <= 21001231) v = String(Math.round(v));
    else return null;
  }
  const s = tidy(v);
  let m = /^(\d{4})(\d{2})(\d{2})/.exec(s) ?? /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(s) ?? /^(\d{2})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    return ymd(y < 100 ? y + 2000 : y, Number(m[2]), Number(m[3]));
  }
  m = /^(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?$/.exec(s);
  if (m && hint) {
    const mo = Number(m[1]);
    let y = hint.year;
    if (hint.month) {
      if (mo - hint.month > 6) y--;
      else if (hint.month - mo > 6) y++;
    }
    const out = ymd(y, mo, Number(m[2]));
    if (out && hint.notAfter && out > hint.notAfter) return ymd(y - 1, mo, Number(m[2]));
    return out;
  }
  return null;
}
