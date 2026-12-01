/**
 * 계산 (화면과 분리 — tests/calc.test.ts)
 *   남은 돈 = 수입 − 고정비 − 이번 달 용돈 − 가계 지출(용돈으로 분류한 거래 제외, 미분류 포함)
 */
import { norm } from "./categorize";
import { addMonth, amountAt } from "./month";
import type { AppData, Card, Cls, FixedCost, Month, Tx } from "./types";

export const UNCATEGORIZED = "미지정";

export function fixedForMonth(d: AppData, m: Month): (FixedCost & { amount: number })[] {
  const out: (FixedCost & { amount: number })[] = [];
  for (const f of d.fixedCosts) {
    if (f.startMonth > m || (f.endMonth && f.endMonth < m)) continue;
    const amount = amountAt(f.history, m);
    if (amount == null) continue;
    out.push({ ...f, amount });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

export const allowanceFor = (d: AppData, m: Month) => amountAt(d.allowances, m) ?? 0;

export const txOfMonth = (d: AppData, m: Month) =>
  d.transactions.filter((t) => t.month === m).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

export const isPocket = (t: Tx) => t.cls === "pocket";

export function methodLabel(d: AppData, t: Tx) {
  if (t.method === "card") {
    const c = d.cards.find((x) => x.id === t.cardId);
    return c ? cardLabel(c) : "카드";
  }
  return t.method === "cash" ? "현금" : "이체";
}
export const cardLabel = (c: Card) => (c.name && c.name !== c.issuer ? `${c.issuer} ${c.name}` : c.issuer);

export interface MonthSummary {
  month: Month;
  income: number;
  salary: number;
  incomes: AppData["incomes"];
  fixed: (FixedCost & { amount: number })[];
  fixedTotal: number;
  allowance: number;
  house: Tx[];
  houseTotal: number;
  pocket: Tx[];
  pocketUsed: number;
  unclassified: number;
  balance: number;
  /** 기록이 하나라도 있는 달인지 (월급·거래) */
  recorded: boolean;
  closed?: { at: string; balance: number };
}

export function monthSummary(d: AppData, m: Month): MonthSummary {
  const incomes = d.incomes.filter((i) => i.month === m);
  const income = incomes.reduce((a, i) => a + i.amount, 0);
  const fixed = fixedForMonth(d, m);
  const fixedTotal = fixed.reduce((a, f) => a + f.amount, 0);
  const allowance = allowanceFor(d, m);
  const txs = txOfMonth(d, m);
  const house = txs.filter((t) => !isPocket(t));
  const pocket = txs.filter(isPocket);
  const houseTotal = house.reduce((a, t) => a + t.amount, 0);
  return {
    month: m,
    income,
    salary: incomes.filter((i) => i.kind === "salary").reduce((a, i) => a + i.amount, 0),
    incomes,
    fixed,
    fixedTotal,
    allowance,
    house,
    houseTotal,
    pocket,
    pocketUsed: pocket.reduce((a, t) => a + t.amount, 0),
    unclassified: txs.filter((t) => !t.cls).length,
    balance: income - fixedTotal - allowance - houseTotal,
    recorded: incomes.length > 0 || txs.length > 0,
    closed: d.closings[m],
  };
}

/** 항목별 합계 (가계 지출만) → 큰 순서 */
export function byCategory(txs: Tx[]): { name: string; amount: number }[] {
  const m = new Map<string, number>();
  for (const t of txs) m.set(t.category || UNCATEGORIZED, (m.get(t.category || UNCATEGORIZED) ?? 0) + t.amount);
  return [...m].map(([name, amount]) => ({ name, amount })).filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount);
}

export interface CategoryCompare {
  name: string;
  amount: number;
  prev: number;
  diff: number;
  rising: boolean;
}

/** 이번 달 항목별 + 지난달 비교, 많이 늘어난 TOP 3 표시 */
export function categoryCompare(d: AppData, m: Month): CategoryCompare[] {
  const now = byCategory(monthSummary(d, m).house);
  const prev = new Map(byCategory(monthSummary(d, addMonth(m, -1)).house).map((x) => [x.name, x.amount]));
  const rows = now.map((x) => ({ ...x, prev: prev.get(x.name) ?? 0, diff: x.amount - (prev.get(x.name) ?? 0), rising: false }));
  const top = [...rows].filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3);
  for (const r of top) r.rising = true;
  return rows;
}

export function topMerchants(txs: Tx[], n = 10) {
  const m = new Map<string, { name: string; amount: number; count: number }>();
  for (const t of txs) {
    const k = norm(t.merchant);
    const cur = m.get(k) ?? { name: t.merchant, amount: 0, count: 0 };
    cur.amount += t.amount;
    if (t.amount > 0) cur.count++;
    m.set(k, cur);
  }
  return [...m.values()].filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, n);
}

export interface TrendPoint {
  month: Month;
  income: number;
  spending: number;
  balance: number;
  recorded: boolean;
}

/** 최근 n개월 (m 포함) */
export function trend(d: AppData, m: Month, n = 12): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = monthSummary(d, addMonth(m, -i));
    const spending = s.recorded ? s.fixedTotal + s.allowance + s.houseTotal : 0;
    out.push({ month: s.month, income: s.income, spending, balance: s.recorded ? s.balance : 0, recorded: s.recorded });
  }
  return out;
}

/** 한 해 월별 + 항목별 */
export function annual(d: AppData, year: number) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const s = monthSummary(d, `${year}-${String(i + 1).padStart(2, "0")}`);
    return {
      month: s.month,
      recorded: s.recorded,
      income: s.income,
      fixed: s.recorded ? s.fixedTotal + s.allowance : 0,
      house: s.houseTotal,
      pocket: s.pocketUsed,
      balance: s.recorded ? s.balance : 0,
      closed: !!s.closed,
    };
  });
  const cats = new Map<string, number[]>();
  months.forEach((mm, i) => {
    for (const c of byCategory(monthSummary(d, mm.month).house)) {
      const arr = cats.get(c.name) ?? Array(12).fill(0);
      arr[i] += c.amount;
      cats.set(c.name, arr);
    }
  });
  const categories = [...cats].map(([name, arr]) => ({ name, months: arr, total: arr.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
  const sum = (k: "income" | "fixed" | "house" | "pocket" | "balance") => months.reduce((a, x) => a + x[k], 0);
  const active = months.filter((x) => x.recorded).length;
  return {
    year,
    months,
    categories,
    total: { income: sum("income"), fixed: sum("fixed"), house: sum("house"), pocket: sum("pocket"), balance: sum("balance") },
    active,
  };
}

/** 카드 명세서 마감일로 가계부 달 정하기 */
export function usageMonth(d: AppData, date: string, cardId?: string): Month {
  let m = date.slice(0, 7);
  const c = cardId ? d.cards.find((x) => x.id === cardId) : undefined;
  if (c?.cutoff && Number(date.slice(8, 10)) > c.cutoff) m = addMonth(m, 1);
  return m;
}

/** 확정한 달이면 확정 안 된 다음 달로 */
export function targetMonth(d: AppData, date: string, cardId?: string): Month {
  let m = usageMonth(d, date, cardId);
  for (let i = 0; i < 240 && d.closings[m]; i++) m = addMonth(m, 1);
  return m;
}

/** 가맹점 규칙 (긴 글자 먼저) */
export function matchRule(d: AppData, merchant: string) {
  const n = norm(merchant);
  return [...d.rules].sort((a, b) => b.pattern.length - a.pattern.length).find((r) => r.pattern && n.includes(r.pattern));
}

/** 분류 짐작: 규칙 → 같은 가맹점 지난 거래 → 없음 */
export function suggestFor(d: AppData, merchant: string): { cls?: Cls; category?: string; by: "rule" | "history" | null } {
  const r = matchRule(d, merchant);
  if (r) return { cls: r.cls, category: r.category, by: "rule" };
  const n = norm(merchant);
  for (let i = d.transactions.length - 1; i >= 0; i--) {
    const t = d.transactions[i];
    if (t.cls && norm(t.merchant) === n) return { cls: t.cls, category: t.category, by: "history" };
  }
  return { by: null };
}

/** 규칙 저장 (같은 글자면 고침) */
export function withRule(d: AppData, pattern: string, cls?: Cls, category?: string): AppData {
  const p = norm(pattern);
  if (!p) return d;
  return { ...d, rules: [...d.rules.filter((r) => r.pattern !== p), { pattern: p, cls, category }] };
}
