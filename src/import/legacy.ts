/**
 * 예전 엑셀 가계부(.xlsx) 가져오기 — 달마다 시트 하나('4월', '10월' …)
 *
 *   A1 '26년 4월' | C1 수입 | D1 지출
 *   월급            | 5일 | 3,855,764 |
 *   보험·저축 등     | 10일 |          | -106,452   ← 월급 아래로 빈 줄까지 = 고정비 ('용돈' 줄은 용돈 금액)
 *   (빈 줄)
 *   무타공          |     |          | -100,000   ← 빈 줄 뒤 첫 구분 제목 전 = 그 달 한 번 쓴 돈(이체)
 *   새마을금고카드                                ← 구분 제목: …카드 / 현금… / 이체… (금액 없는 줄)
 *   오늘의집        | 2026-04-27 |  | -50,400 | 비고
 *   맨 아래 =C2+SUM(D3:D..) = 남은 돈 (엑셀이 계산해 둔 값으로 맞는지 확인)
 *
 * 거래는 모두 가계 지출, 가계부 달 = 시트의 달(명세서 기준). 같은 파일을 다시 가져와도 겹치지 않음(key).
 * 이름이 조금 다른 고정비(오타)는 하나로, 0원이 된 고정비는 그 전 달까지로 끝낸다.
 */
import { guessCategory, tidy } from "../domain/categorize";
import { setAmountFrom } from "../domain/month";
import { uid, type AppData, type Method, type Month } from "../domain/types";
import { ImportError, readTables, type Cell, type Table } from "./sheet";
import { evalArith, parseAmount, parseDate } from "./values";

const ISSUERS: [string, string][] = [
  ["삼성", "삼성카드"], ["새마을", "MG새마을금고"], ["MG", "MG새마을금고"], ["하나", "하나카드"], ["신한", "신한카드"],
  ["국민", "KB국민카드"], ["KB", "KB국민카드"], ["현대", "현대카드"], ["롯데", "롯데카드"], ["우리", "우리카드"],
  ["농협", "NH농협카드"], ["NH", "NH농협카드"], ["BC", "BC카드"], ["비씨", "BC카드"],
];
/** 새로 만드는 카드의 명세서 마감일 (예전 엑셀에서 삼성카드는 23일~다음 달 22일을 한 달로 묶음) */
export const DEFAULT_CUTOFF: Record<string, number> = { 삼성카드: 22 };

interface Section {
  method: Method;
  issuer?: string;
  title: string;
}
export function sectionOf(name: string): Section | null {
  if (name.includes("현금")) return { method: "cash", title: name };
  if (name.includes("이체") && !name.includes("카드")) return { method: "transfer", title: name };
  if (name.includes("카드") || name.includes("새마을")) {
    const issuer = ISSUERS.find(([k]) => name.includes(k))?.[1] ?? `${name.replace("카드", "").trim()}카드`;
    return { method: "card", issuer, title: name };
  }
  return null;
}

export interface LegacyTx {
  date: string;
  noDate: boolean;
  merchant: string;
  amount: number;
  memo: string;
  method: Method;
  issuer?: string;
  section: string;
  category?: string;
}
export interface LegacyMonth {
  month: Month;
  sheet: string;
  salary: number;
  otherIncomes: { name: string; amount: number }[];
  allowance: number | null;
  fixed: { name: string; amount: number; day: string }[];
  tx: LegacyTx[];
  excelBalance: number | null;
  fixedTotal: number;
  txTotal: number;
  balance: number;
}
export interface LegacyPlan {
  fileName: string;
  months: LegacyMonth[];
  fixedCosts: { name: string; aliases: string[]; startMonth: Month; endMonth?: Month; history: { from: Month; amount: number }[]; category?: string; memo: string }[];
  allowances: { from: Month; amount: number }[];
  skippedSheets: string[];
  warnings: string[];
}

const cellNum = (v: Cell | undefined, f: string | null | undefined): number | null => {
  const n = parseAmount(v ?? null);
  if (n != null) return n;
  if (f) {
    const r = evalArith(f);
    if (r != null) return Math.round(r);
  }
  return null;
};

function parseSheet(t: Table, year: number, mo: number, month: Month, warnings: string[]): LegacyMonth {
  const out: LegacyMonth = { month, sheet: t.name, salary: 0, otherIncomes: [], allowance: null, fixed: [], tx: [], excelBalance: null, fixedTotal: 0, txTotal: 0, balance: 0 };
  let state: "head" | "fixed" | "gap" | "section" = "head";
  let section: Section | null = null;
  for (let r = 1; r < t.rows.length; r++) {
    const row = t.rows[r] ?? [];
    const f = t.formulas?.[r] ?? [];
    const name = tidy(row[0]);
    const income = cellNum(row[2], f[2]);
    const dRaw = row[3];
    const expense = cellNum(dRaw, f[3]);
    const memo = tidy(row[4]);
    if (!name) {
      const fd = (f[3] ?? "").replace(/\s/g, "").toUpperCase();
      if (fd.startsWith("C2+")) {
        if (typeof dRaw === "number") out.excelBalance = Math.round(dRaw);
      } else if (state === "fixed") state = "gap";
      continue;
    }
    if (income == null && expense == null) {
      const sec = sectionOf(name);
      if (sec) {
        section = sec;
        state = "section";
      } else if (state === "fixed") out.fixed.push({ name, amount: 0, day: tidy(row[1]) });
      continue;
    }
    if (income != null && name.includes("월급") && !out.salary) {
      out.salary = income;
      state = "fixed";
      continue;
    }
    if (income != null) {
      out.otherIncomes.push({ name, amount: income });
      continue;
    }
    const amount = -(expense as number); // 엑셀은 지출을 음수로 적음 → 가계부는 지출 양수
    if (state === "head" || state === "fixed") {
      state = "fixed";
      if (name.replace(/\s/g, "") === "용돈") out.allowance = amount;
      else if (amount < 0) warnings.push(`${month} 고정비 '${name}' 금액이 +라서 건너뛰었어요.`);
      else out.fixed.push({ name, amount, day: tidy(row[1]) });
      continue;
    }
    const d = parseDate(row[1], { year, month: mo });
    out.tx.push({
      date: d ?? `${month}-01`,
      noDate: !d,
      merchant: name.slice(0, 100),
      amount,
      memo: [memo, d ? "" : "날짜 없음"].filter(Boolean).join(" · ").slice(0, 200),
      method: state === "section" && section ? section.method : "transfer",
      issuer: state === "section" ? section?.issuer : undefined,
      section: state === "section" && section ? section.title : "한 번 쓴 돈",
      category: guessCategory(name, memo),
    });
  }
  out.fixedTotal = out.fixed.reduce((a, x) => a + x.amount, 0);
  out.txTotal = out.tx.reduce((a, x) => a + x.amount, 0);
  out.balance = out.salary + out.otherIncomes.reduce((a, x) => a + x.amount, 0) - out.fixedTotal - (out.allowance ?? 0) - out.txTotal;
  return out;
}

/** 두 이름이 얼마나 비슷한지 (0~1, difflib 비슷하게: 2*공통글자/전체) */
function similar(a: string, b: string) {
  const ca = [...a];
  const cb = [...b];
  let common = 0;
  const used = new Array(cb.length).fill(false);
  for (const ch of ca) {
    const i = cb.findIndex((x, k) => !used[k] && x === ch);
    if (i >= 0) {
      used[i] = true;
      common++;
    }
  }
  return (2 * common) / (ca.length + cb.length || 1);
}

export function parseLegacy(bytes: Uint8Array, fileName = ""): LegacyPlan {
  const tables = readTables(bytes, fileName, { formulas: true });
  const months: LegacyMonth[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  let yearHint: number | null = null;
  for (const t of tables) {
    const m = /^\s*(\d{1,2})\s*월\s*$/.exec(t.name);
    const mo = m ? Number(m[1]) : 0;
    if (!m || mo < 1 || mo > 12) {
      skipped.push(t.name);
      continue;
    }
    const ym = /(\d{2,4})\s*년/.exec(tidy(t.rows[0]?.[0]));
    let year: number;
    if (ym) year = Number(ym[1]) < 100 ? Number(ym[1]) + 2000 : Number(ym[1]);
    else if (yearHint) year = yearHint + (months.length && mo < Number(months[months.length - 1].month.slice(5)) ? 1 : 0);
    else year = new Date().getFullYear();
    yearHint = year;
    const month = `${year}-${String(mo).padStart(2, "0")}`;
    if (months.some((x) => x.month === month)) {
      warnings.push(`'${t.name}' 시트는 ${month}이 이미 있어서 건너뛰었어요.`);
      continue;
    }
    months.push(parseSheet(t, year, mo, month, warnings));
  }
  if (!months.length) throw new ImportError("'4월', '10월'처럼 달 이름으로 된 시트를 찾지 못했어요.");
  months.sort((a, b) => a.month.localeCompare(b.month));

  // 고정비 묶기 (오타 비슷한 이름은 하나로)
  const items: { name: string; aliases: string[]; amounts: Record<string, number>; day: string }[] = [];
  for (const mo of months)
    for (const f of mo.fixed) {
      let hit = items.find((x) => x.name === f.name);
      if (!hit) hit = items.find((x) => !(mo.month in x.amounts) && [x.name, ...x.aliases].some((n) => similar(n, f.name) >= 0.75));
      if (!hit) {
        hit = { name: f.name, aliases: [], amounts: {}, day: f.day };
        items.push(hit);
      } else if (hit.name !== f.name) {
        hit.aliases.push(hit.name);
        hit.name = f.name;
      }
      hit.amounts[mo.month] = (hit.amounts[mo.month] ?? 0) + f.amount;
    }
  const all = months.map((m) => m.month);
  const fixedCosts: LegacyPlan["fixedCosts"] = [];
  for (const x of items) {
    const paid = all.filter((m) => (x.amounts[m] ?? 0) > 0);
    if (!paid.length) continue;
    const start = paid[0];
    const last = paid[paid.length - 1];
    const end = last === all[all.length - 1] ? undefined : last;
    let history: { from: Month; amount: number }[] = [];
    let prev: number | null = null;
    for (const m of all) {
      if (m < start || (end && m > end)) continue;
      const a = x.amounts[m] ?? 0;
      if (a !== prev) {
        history = setAmountFrom(history, m, a);
        prev = a;
      }
    }
    fixedCosts.push({ name: x.name, aliases: [...new Set(x.aliases)], startMonth: start, endMonth: end, history, category: guessCategory(x.name), memo: /^\d{1,2}\s*일$/.test(x.day) ? `매월 ${x.day}` : "" });
  }
  const allowances: { from: Month; amount: number }[] = [];
  let prev: number | null = null;
  for (const m of months)
    if (m.allowance != null && m.allowance !== prev) {
      allowances.push({ from: m.month, amount: m.allowance });
      prev = m.allowance;
    }
  return { fileName, months, fixedCosts, allowances, skippedSheets: skipped, warnings };
}

export interface LegacyResult {
  months: Month[];
  skippedMonths: Month[];
  fixedAdded: number;
  fixedSkipped: string[];
  txAdded: number;
  txDuplicate: number;
  cardsCreated: string[];
}

/** 정리한 내용을 자료에 넣는다 (새 자료를 돌려줌) */
export function applyLegacy(d0: AppData, plan: LegacyPlan): { data: AppData; result: LegacyResult } {
  const d: AppData = structuredClone(d0);
  const res: LegacyResult = { months: [], skippedMonths: [], fixedAdded: 0, fixedSkipped: [], txAdded: 0, txDuplicate: 0, cardsCreated: [] };
  const cardIds: Record<string, string> = {};
  for (const issuer of new Set(plan.months.flatMap((m) => m.tx.map((t) => t.issuer).filter(Boolean) as string[]))) {
    const c = d.cards.find((x) => x.issuer === issuer && x.active) ?? d.cards.find((x) => x.issuer === issuer);
    if (c) cardIds[issuer] = c.id;
    else {
      const id = uid("c");
      d.cards.push({ id, issuer, name: issuer, active: true, cutoff: DEFAULT_CUTOFF[issuer], memo: "예전 엑셀에서 가져옴" });
      cardIds[issuer] = id;
      res.cardsCreated.push(issuer);
    }
  }
  const names = new Set(d.fixedCosts.map((f) => f.name));
  for (const f of plan.fixedCosts) {
    if (names.has(f.name) || f.aliases.some((a) => names.has(a))) {
      res.fixedSkipped.push(f.name);
      continue;
    }
    d.fixedCosts.push({ id: uid("f"), name: f.name, category: f.category, startMonth: f.startMonth, endMonth: f.endMonth, history: f.history, memo: f.memo || undefined });
    res.fixedAdded++;
  }
  for (const a of plan.allowances) d.allowances = setAmountFrom(d.allowances, a.from, a.amount);
  const keys = new Set(d.transactions.map((t) => t.key).filter(Boolean));
  for (const m of plan.months) {
    if (d.closings[m.month]) {
      res.skippedMonths.push(m.month);
      continue;
    }
    if (m.salary) {
      d.incomes = d.incomes.filter((i) => !(i.month === m.month && i.kind === "salary"));
      d.incomes.push({ id: uid("i"), month: m.month, kind: "salary", amount: m.salary });
    }
    for (const i of m.otherIncomes)
      if (!d.incomes.some((x) => x.month === m.month && x.kind === "other" && x.amount === i.amount && x.memo === i.name))
        d.incomes.push({ id: uid("i"), month: m.month, kind: "other", amount: i.amount, memo: i.name });
    const seen: Record<string, number> = {};
    for (const t of m.tx) {
      const base = `${t.date}|${t.amount}|${t.merchant}`;
      seen[base] = (seen[base] ?? 0) + 1;
      const key = `legacy|${m.month}|${base}|${seen[base]}`;
      if (keys.has(key)) {
        res.txDuplicate++;
        continue;
      }
      keys.add(key);
      d.transactions.push({
        id: uid("t"), date: t.date, month: m.month, merchant: t.merchant, amount: t.amount, method: t.method,
        cardId: t.issuer ? cardIds[t.issuer] : undefined, cls: "house", category: t.category, memo: t.memo || undefined,
        source: plan.fileName.slice(0, 200), key,
      });
      res.txAdded++;
    }
    res.months.push(m.month);
  }
  return { data: d, result: res };
}
