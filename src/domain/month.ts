import type { Month } from "./types";

export const thisMonth = (d = new Date()): Month => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const today = (d = new Date()) => `${thisMonth(d)}-${String(d.getDate()).padStart(2, "0")}`;

export function addMonth(m: Month, step: number): Month {
  let y = Number(m.slice(0, 4));
  let mo = Number(m.slice(5, 7)) + step;
  while (mo < 1) {
    mo += 12;
    y--;
  }
  while (mo > 12) {
    mo -= 12;
    y++;
  }
  return `${y}-${String(mo).padStart(2, "0")}`;
}

export const isMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** 이력 [{from, amount}] 에서 그 달 금액 (from <= m 중 가장 최근). 없으면 null */
export function amountAt(history: { from: Month; amount: number }[], m: Month): number | null {
  let best: { from: Month; amount: number } | null = null;
  for (const h of history) if (h.from <= m && (!best || h.from > best.from)) best = h;
  return best ? best.amount : null;
}

/** 이력에 '그 달부터 이 금액'을 넣거나 바꾼다 (정렬 유지) */
export function setAmountFrom(history: { from: Month; amount: number }[], from: Month, amount: number) {
  return [...history.filter((h) => h.from !== from), { from, amount }].sort((a, b) => a.from.localeCompare(b.from));
}
