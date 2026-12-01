/**
 * 엑셀 내보내기
 *  월: '가계부' 시트 — 예전 엑셀과 비슷한 모양. 구분 | 항목 | 날짜 | 수입 | 지출 | 분류 | 비고
 *      수입 → 고정비 → 용돈 → 카드별 가계 지출 → 현금 → 이체 (지출은 양수), 맨 아래 수입 합계·지출 합계·남은 돈 수식,
 *      오른쪽 구분별 합계(SUMIF), 아래 용돈 사용 내역(합계에 안 들어감)
 *  연: '월별' 시트(합계 수식) + '항목별' 시트
 */
import * as XLSX from "xlsx";
import { annual, methodLabel, monthSummary } from "./calc";
import type { AppData, Month } from "./types";

type Row = (string | number | null)[];
const f = (formula: string): XLSX.CellObject => ({ t: "n", f: formula });

export function monthWorkbook(d: AppData, m: Month): Uint8Array<ArrayBuffer> {
  const s = monthSummary(d, m);
  const rows: Row[] = [];
  for (const i of s.incomes) rows.push(["수입", i.kind === "salary" ? "월급" : i.kind === "bonus" ? "상여금" : i.memo || "기타 수입", "", i.amount, null, "", i.kind === "salary" ? "" : (i.memo ?? "")]);
  for (const x of s.fixed) rows.push(["고정비", x.name, "", null, x.amount, x.category ?? "", x.memo ?? ""]);
  rows.push(["용돈", "용돈", "", null, s.allowance, "", ""]);
  const order: string[] = [];
  for (const t of s.house) {
    const k = methodLabel(d, t);
    if (!order.includes(k)) order.push(k);
  }
  order.sort((a, b) => Number(a === "현금" || a === "이체") - Number(b === "현금" || b === "이체") || Number(a === "이체") - Number(b === "이체"));
  for (const k of order)
    for (const t of s.house.filter((x) => methodLabel(d, x) === k)) rows.push([k, t.merchant, t.date, null, t.amount, t.category ?? "", t.memo ?? ""]);

  const aoa: (Row | (string | number | null | XLSX.CellObject)[])[] = [
    [`${m.slice(0, 4)}년 ${Number(m.slice(5))}월 가계부`],
    ["지출은 양수로 적어요. 금액을 고치면 아래 합계와 남은 돈이 다시 계산돼요."],
    [],
    ["구분", "항목", "날짜", "수입", "지출", "분류", "비고", null, "구분별 합계", null],
  ];
  const first = 5;
  const last = first + rows.length - 1;
  const secs: string[] = [];
  for (const r of rows) if (!secs.includes(String(r[0]))) secs.push(String(r[0]));
  rows.forEach((r, i) => {
    const line: (string | number | null | XLSX.CellObject)[] = [...r, null];
    const sec = secs[i];
    if (sec != null) {
      const col = sec === "수입" ? "D" : "E";
      line.push(sec, f(`SUMIF($A$${first}:$A$${last},I${first + i},$${col}$${first}:$${col}$${last})`));
    }
    aoa.push(line);
  });
  const t = last + 2;
  aoa.push([]);
  aoa.push([null, "수입 합계", null, null, f(`SUM(D${first}:D${last})`)]);
  aoa.push([null, "지출 합계", null, null, f(`SUM(E${first}:E${last})`)]);
  aoa.push([null, "남은 돈", null, null, f(`E${t}-E${t + 1}`)]);
  if (s.pocket.length) {
    aoa.push([], [], ["용돈 사용 내역", null, "용돈 금액 안에서 쓴 것이라 남은 돈 계산에는 들어가지 않아요."]);
    const start = aoa.length + 1;
    for (const x of s.pocket) aoa.push(["용돈", x.merchant, x.date, null, x.amount, x.category ?? "", x.memo ?? methodLabel(d, x)]);
    aoa.push([null, "용돈 사용 합계", null, null, f(`SUM(E${start}:E${aoa.length})`)]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa as unknown[][]);
  ws["!cols"] = [14, 30, 12, 13, 13, 12, 24, 3, 14, 14].map((wch) => ({ wch }));
  const money = "#,##0;[Red]-#,##0";
  for (const addr of Object.keys(ws)) {
    if (addr[0] === "!") continue;
    const c = ws[addr] as XLSX.CellObject;
    if ((addr.startsWith("D") || addr.startsWith("E") || addr.startsWith("J")) && (c.t === "n" || c.f)) c.z = money;
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "가계부");
  const all = [...s.house, ...s.pocket].sort((a, b) => a.date.localeCompare(b.date));
  const ws2 = XLSX.utils.aoa_to_sheet([
    ["날짜", "사용처", "금액", "결제", "분류", "항목", "비고"],
    ...all.map((x) => [x.date, x.merchant, x.amount, methodLabel(d, x), x.cls === "pocket" ? "용돈" : "가계", x.category ?? "", x.memo ?? ""]),
  ]);
  ws2["!cols"] = [12, 28, 12, 16, 8, 12, 24].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws2, "사용내역");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer) as Uint8Array<ArrayBuffer>;
}

export function yearWorkbook(d: AppData, year: number): Uint8Array<ArrayBuffer> {
  const a = annual(d, year);
  const ws = XLSX.utils.aoa_to_sheet([
    [`${year}년 가계부 (단위: 원)`],
    [],
    ["월", "수입", "고정비·용돈", "가계 지출", "용돈 사용", "남은 돈", "결산"],
    ...a.months.map((m) => [`${Number(m.month.slice(5))}월`, m.income, m.fixed, m.house, m.pocket, m.balance, m.closed ? "확정" : ""]),
    ["합계", ...["B", "C", "D", "E", "F"].map((c) => ({ t: "n", f: `SUM(${c}4:${c}15)` }) as XLSX.CellObject), ""],
  ] as unknown[][]);
  ws["!cols"] = [8, 14, 14, 14, 14, 14, 8].map((wch) => ({ wch }));
  const ws2 = XLSX.utils.aoa_to_sheet([
    ["항목", ...Array.from({ length: 12 }, (_, i) => `${i + 1}월`), "합계"],
    ...a.categories.map((c, i) => [c.name, ...c.months, { t: "n", f: `SUM(B${i + 2}:M${i + 2})` }]),
  ] as unknown[][]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "월별");
  XLSX.utils.book_append_sheet(wb, ws2, "항목별");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer) as Uint8Array<ArrayBuffer>;
}
