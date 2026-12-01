/**
 * 카드사 명세서·이용내역 가져오기 (.xlsx · .xls · HTML 표 · CSV · 복사해 붙여넣은 표)
 *
 * 1. 표에서 제목 줄 찾기(이용일·가맹점·금액 글자) → 칸 맞춤: 저장된 모양 → 제목 글자로 짐작 → 못 찾으면 사용자가 고름
 * 2. 줄마다 날짜·가맹점·금액·할부·취소. 합계 줄·날짜 아닌 줄은 건너뜀.
 *    취소: 금액 음수 또는 '취소' 표시 → 음수, 같은 파일의 원거래 분류를 따라감(같은 묶음에서 상계)
 *    할부: billing(결제 기준) = 이번 달 원금+수수료 / usage(사용 기준) = 1회차만 전체 금액
 * 3. 이미 있는 거래(같은 카드·날짜·금액·가맹점, 공백 무시)는 '이미 있음'으로 빼 둠 (예전 엑셀에서 넣은 줄 포함)
 * 4. 분류: 가맹점 규칙 → 같은 가맹점 지난 거래 → 이름 짐작(편의점·카페는 용돈 추천)
 * 가계부 달: 기본은 '명세서 하나 = 한 달'(날짜가 가장 많은 달을 제안)
 */
import { suggestFor, targetMonth, withRule } from "../domain/calc";
import { guessCategory, looksPocket, norm, tidy } from "../domain/categorize";
import { today } from "../domain/month";
import { uid, type AppData, type Cls, type Month } from "../domain/types";
import { decodeText, ImportError, readTables, type Cell, type Table } from "./sheet";
import { parseAmount, parseDate } from "./values";

export const FIELDS = ["date", "merchant", "amount", "approval", "months", "round", "principal", "fee", "cancel"] as const;
export type Field = (typeof FIELDS)[number];
export type Mapping = Partial<Record<Field, number>>;
export const FIELD_LABELS: Record<Field, string> = {
  date: "이용일", merchant: "가맹점", amount: "이용금액", approval: "승인번호", months: "할부 개월",
  round: "회차", principal: "이번 달 원금", fee: "이자·수수료", cancel: "취소 여부",
};
export const REQUIRED: Field[] = ["date", "merchant", "amount"];
const KEYWORDS: Record<Field, string[]> = {
  date: ["이용일자", "이용일", "거래일자", "거래일", "승인일자", "승인일", "사용일자", "사용일", "매출일", "일자", "날짜"],
  merchant: ["가맹점명", "이용가맹점", "가맹점", "이용하신곳", "이용처", "사용처", "적요", "내용", "상호"],
  amount: ["이용금액", "승인금액", "거래금액", "사용금액", "매출금액", "결제금액", "금액"],
  approval: ["승인번호"],
  months: ["할부개월", "개월"],
  round: ["회차", "할부회차"],
  principal: ["결제원금", "원금", "청구원금"],
  fee: ["이자/수수료", "수수료", "이자"],
  cancel: ["취소여부", "취소구분", "상태", "취소"],
};
const ISSUER_HINTS: [string, string][] = [
  ["samsung", "삼성카드"], ["삼성", "삼성카드"], ["hana", "하나카드"], ["하나", "하나카드"], ["shinhan", "신한카드"], ["신한", "신한카드"],
  ["kbcard", "KB국민카드"], ["국민", "KB국민카드"], ["hyundai", "현대카드"], ["현대카드", "현대카드"], ["lotte", "롯데카드"], ["롯데", "롯데카드"],
  ["woori", "우리카드"], ["우리카드", "우리카드"], ["nhcard", "NH농협카드"], ["농협", "NH농협카드"], ["kfcc", "MG새마을금고"], ["새마을", "MG새마을금고"],
];
export const issuerHint = (text: string) => ISSUER_HINTS.find(([k]) => norm(text).includes(k))?.[1];

function headerScore(row: Cell[]) {
  const cells = row.filter((c) => c != null && c !== "").map((c) => norm(String(c)));
  return REQUIRED.filter((f) => cells.some((c) => KEYWORDS[f].some((k) => c === norm(k) || c.includes(norm(k))))).length;
}
export function findHeader(rows: Cell[][]): number | null {
  let best = 0;
  let at: number | null = null;
  rows.slice(0, 40).forEach((r, i) => {
    const s = headerScore(r ?? []);
    if (s > best) {
      best = s;
      at = i;
    }
  });
  return best >= 2 ? at : null;
}
export function guessMapping(header: string[]): Mapping {
  const cells = header.map(norm);
  const used = new Set<number>();
  const out: Mapping = {};
  for (const f of FIELDS)
    for (const k of KEYWORDS[f]) {
      const nk = norm(k);
      let hit = cells.findIndex((c, i) => !used.has(i) && c === nk);
      if (hit < 0) hit = cells.findIndex((c, i) => !used.has(i) && c.includes(nk));
      if (hit >= 0) {
        out[f] = hit;
        used.add(hit);
        break;
      }
    }
  return out;
}
export const signature = (header: string[]) => header.map(tidy).join("|").slice(0, 500);

interface RawRow {
  date: string;
  merchant: string;
  amountFull: number;
  canceled: boolean;
  months: number;
  round: number;
  principal: number | null;
  fee: number;
  approval: string;
}

export interface PreviewRow {
  idx: number;
  date: string;
  merchant: string;
  amount: number;
  memo: string;
  installment: number;
  round: number;
  approval: string;
  canceled: boolean;
  duplicate: boolean;
  include: boolean;
  cls?: Cls;
  category?: string;
  by: "rule" | "history" | "guess";
}
export type CardPreview =
  | { status: "needs_mapping"; headers: string[]; sample: string[][]; mapping: Mapping; signature: string }
  | {
      status: "ok";
      rows: PreviewRow[];
      total: number;
      duplicates: number;
      fileTotalMatch: boolean;
      defaultMonth: Month;
      range: [string, string];
      skippedInstallments: number;
      formats: Record<string, Mapping>;
      issuer?: string;
    };

const at = (r: Cell[], i?: number) => (i == null ? null : (r[i] ?? null));

function extract(tables: Table[], override: Mapping | undefined, saved: Record<string, Mapping>) {
  const rows: RawRow[] = [];
  const totals: number[] = [];
  const formats: Record<string, Mapping> = {};
  let needs: Extract<CardPreview, { status: "needs_mapping" }> | null = null;
  const yearNow = new Date().getFullYear();
  const notAfter = (() => {
    const t = new Date();
    t.setDate(t.getDate() + 31);
    return today(t);
  })();
  for (const t of tables) {
    let h = findHeader(t.rows);
    if (h == null) {
      h = t.rows.findIndex((r) => (r ?? []).filter((c) => c != null && c !== "").length >= 2);
      if (h < 0) continue;
    }
    const header = (t.rows[h] ?? []).map((c) => tidy(c));
    const sig = signature(header);
    const mapping = override ?? saved[sig] ?? guessMapping(header);
    if (REQUIRED.some((f) => mapping[f] == null)) {
      needs ??= { status: "needs_mapping", headers: header, sample: t.rows.slice(h + 1, h + 6).map((r) => (r ?? []).map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : tidy(c)))), mapping, signature: sig };
      continue;
    }
    formats[sig] = mapping;
    let hint = { year: yearNow, notAfter };
    for (const r0 of t.rows.slice(h + 1)) {
      const r = r0 ?? [];
      if (!r.some((c) => c != null && c !== "")) continue;
      if (r.some((c) => /합계|총계/.test(tidy(c)))) {
        for (const c of r) {
          const n = parseAmount(c);
          if (n) totals.push(n);
        }
        continue;
      }
      const date = parseDate(at(r, mapping.date), hint);
      const merchant = tidy(at(r, mapping.merchant));
      const amount = parseAmount(at(r, mapping.amount));
      if (!date || !merchant || amount == null) continue;
      hint = { ...hint, year: Number(date.slice(0, 4)) };
      const months = parseAmount(at(r, mapping.months)) ?? 0;
      const cancelTxt = tidy(at(r, mapping.cancel));
      rows.push({
        date, merchant: merchant.slice(0, 100), amountFull: Math.abs(amount),
        canceled: amount < 0 || (cancelTxt.includes("취소") && !cancelTxt.includes("미취소")),
        months: months > 1 ? months : 0, round: parseAmount(at(r, mapping.round)) ?? 0,
        principal: parseAmount(at(r, mapping.principal)), fee: parseAmount(at(r, mapping.fee)) ?? 0,
        approval: tidy(at(r, mapping.approval)).slice(0, 40),
      });
    }
  }
  return { rows, totals, formats, needs };
}

export function previewCard(d: AppData, bytes: Uint8Array, fileName: string, cardId: string | undefined, override?: Mapping): CardPreview {
  const tables = readTables(bytes, fileName);
  const ex = extract(tables, override, d.formats as Record<string, Mapping>);
  if (!ex.rows.length) {
    if (ex.needs) return ex.needs;
    throw new ImportError("가져올 거래를 찾지 못했어요. 이용일·가맹점·금액이 있는 파일인지 확인해 주세요.");
  }
  const basis = d.settings.installmentBasis;
  const existing = new Map<string, number>();
  if (cardId)
    for (const t of d.transactions)
      if (t.cardId === cardId) {
        const k = `${t.date}|${t.amount}|${norm(t.merchant)}`;
        existing.set(k, (existing.get(k) ?? 0) + 1);
      }
  const seen = new Map<string, number>();
  const rows: PreviewRow[] = [];
  let skippedInstallments = 0;
  for (const r of ex.rows) {
    let amt: number | null = r.amountFull;
    if (r.months) {
      if (basis === "usage") amt = r.round <= 1 ? r.amountFull : null;
      else amt = r.principal != null ? Math.abs(r.principal) + Math.abs(r.fee) : Math.round(r.amountFull / r.months);
    }
    if (amt == null) {
      skippedInstallments++;
      continue;
    }
    const amount = r.canceled ? -amt : amt;
    const k = `${r.date}|${amount}|${norm(r.merchant)}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
    const duplicate = (seen.get(k) ?? 0) <= (existing.get(k) ?? 0);
    const s = suggestFor(d, r.merchant);
    let cls = s.cls;
    let category = s.category;
    let by: PreviewRow["by"] = s.by ?? "guess";
    if (!s.by) {
      category = guessCategory(r.merchant);
      cls = looksPocket(r.merchant) ? "pocket" : "house";
      by = "guess";
    }
    const memo = [r.months ? `할부 ${r.round || "?"}/${r.months}개월${basis === "usage" ? " (사용 기준: 전체 금액)" : ""}` : "", r.canceled ? "취소·환불" : ""].filter(Boolean).join(" · ");
    rows.push({ idx: rows.length, date: r.date, merchant: r.merchant, amount, memo, installment: r.months, round: r.round, approval: r.approval, canceled: r.canceled, duplicate, include: !duplicate, cls, category, by });
  }
  for (const r of rows)
    if (r.amount < 0) {
      const o = rows.find((x) => x.amount === -r.amount && norm(x.merchant) === norm(r.merchant));
      if (o) {
        r.cls = o.cls;
        r.category = o.category;
        r.memo = `${r.memo} (원거래 ${o.date.slice(5).replace("-", "/")})`;
      }
    }
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.date.slice(0, 7), (count.get(r.date.slice(0, 7)) ?? 0) + 1);
  const defaultMonth = [...count].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0][0];
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const dates = rows.map((r) => r.date).sort();
  return {
    status: "ok", rows, total, duplicates: rows.filter((r) => r.duplicate).length,
    fileTotalMatch: ex.totals.includes(total) || ex.totals.includes(rows.filter((r) => !r.installment).reduce((a, r) => a + r.amount, 0)),
    defaultMonth, range: [dates[0], dates[dates.length - 1]], skippedInstallments, formats: ex.formats,
    issuer:
      issuerHint(fileName) ??
      (bytes[0] === 0x50 || bytes[0] === 0xd0 ? undefined : issuerHint(decodeText(bytes.slice(0, 20000)).replace(/<[^>]+>/g, " ").slice(0, 3000))) ??
      tables.map((t) => t.rows.slice(0, 5).flat().join(" ")).map(issuerHint).find(Boolean),
  };
}

/** 미리보기에서 고른 대로 넣는다 */
export function applyCard(
  d0: AppData,
  p: Extract<CardPreview, { status: "ok" }>,
  opts: { cardId: string; mode: "statement" | "date"; month?: Month; remember: boolean; fileName: string },
): { data: AppData; added: number; learned: number } {
  if (opts.mode === "statement" && (!opts.month || d0.closings[opts.month])) throw new ImportError(opts.month ? "이미 확정한 달이에요. 확정을 푼 뒤 가져와 주세요." : "가계부 달을 골라 주세요.");
  let d: AppData = structuredClone(d0);
  const keys = new Set(d.transactions.map((t) => t.key).filter(Boolean));
  const seen = new Map<string, number>();
  let added = 0;
  let learned = 0;
  for (const r of p.rows) {
    const base = `${r.date}|${r.amount}|${norm(r.merchant)}|${r.round}|${r.approval}`;
    seen.set(base, (seen.get(base) ?? 0) + 1);
    if (!r.include) continue;
    const key = `card|${opts.cardId}|${base}|${seen.get(base)}`;
    if (keys.has(key)) continue;
    keys.add(key);
    d.transactions.push({
      id: uid("t"), date: r.date, month: opts.mode === "statement" ? (opts.month as Month) : targetMonth(d, r.date, opts.cardId),
      merchant: r.merchant, amount: r.amount, method: "card", cardId: opts.cardId, cls: r.cls, category: r.category,
      memo: r.memo || undefined, installment: r.installment || undefined, round: r.round || undefined, approval: r.approval || undefined,
      source: opts.fileName.slice(0, 200), key,
    });
    added++;
    if (opts.remember && r.cls && r.amount > 0) {
      const old = d.rules.find((x) => x.pattern === norm(r.merchant));
      if (!old || old.cls !== r.cls || old.category !== r.category) {
        d = withRule(d, r.merchant, r.cls, r.category);
        learned++;
      }
    }
  }
  d.formats = { ...d.formats, ...p.formats };
  return { data: d, added, learned };
}
