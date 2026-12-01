/**
 * 계산·가져오기·내보내기·암호화 테스트 (실제 가계 자료는 저장소에 없음 → 같은 모양의 가상 파일을 만들어 씀)
 */
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { annual, monthSummary, suggestFor, targetMonth, usageMonth, withRule } from "../src/domain/calc";
import { guessCategory } from "../src/domain/categorize";
import { monthWorkbook, yearWorkbook } from "../src/domain/excelExport";
import { amountAt, setAmountFrom } from "../src/domain/month";
import { publicExport } from "../src/domain/publish";
import { emptyData, type AppData } from "../src/domain/types";
import { applyCard, previewCard } from "../src/import/card";
import { applyLegacy, parseLegacy } from "../src/import/legacy";
import { htmlTables, readTables } from "../src/import/sheet";
import { evalArith, parseAmount, parseDate } from "../src/import/values";
import { decryptText, encryptText, newShareKey, WrongKeyError } from "../src/sync/crypto";
import { validateData } from "../src/store/storage";

const M = "2026-10";

function household(): AppData {
  const d = emptyData();
  d.incomes.push({ id: "i1", month: M, kind: "salary", amount: 4_000_000 });
  d.fixedCosts.push({ id: "f1", name: "보험", startMonth: "2026-01", history: [{ from: "2026-01", amount: 1_000_000 }] });
  d.allowances.push({ from: "2026-01", amount: 400_000 });
  d.cards.push({ id: "c1", issuer: "삼성카드", name: "삼성카드", active: true, cutoff: 22 });
  d.transactions.push(
    { id: "t1", date: "2026-10-03", month: M, merchant: "마트", amount: 300_000, method: "card", cardId: "c1", cls: "house" },
    { id: "t2", date: "2026-10-04", month: M, merchant: "커피", amount: 50_000, method: "card", cardId: "c1", cls: "pocket" },
    { id: "t3", date: "2026-10-05", month: M, merchant: "편의점", amount: 20_000, method: "cash" },
  );
  return d;
}

const xlsx = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
};

describe("계산", () => {
  it("남은 돈 = 수입 − 고정비 − 용돈 − 가계 지출 (용돈 거래 제외, 미분류는 가계)", () => {
    const s = monthSummary(household(), M);
    expect(s.balance).toBe(4_000_000 - 1_000_000 - 400_000 - 320_000);
    expect(s.pocketUsed).toBe(50_000);
    expect(s.unclassified).toBe(1);
  });
  it("고정비·용돈 이력, 끝난 고정비", () => {
    const d = household();
    d.fixedCosts[0].history = setAmountFrom(d.fixedCosts[0].history, "2026-08", 900_000);
    d.fixedCosts.push({ id: "f2", name: "청약", startMonth: "2026-01", endMonth: "2026-05", history: [{ from: "2026-01", amount: 100_000 }] });
    expect(amountAt(d.fixedCosts[0].history, "2026-07")).toBe(1_000_000);
    expect(monthSummary(d, M).fixedTotal).toBe(900_000);
    expect(monthSummary(d, "2026-05").fixedTotal).toBe(1_100_000);
  });
  it("명세서 마감일·확정한 달 넘기기", () => {
    const d = household();
    expect(usageMonth(d, "2026-10-22", "c1")).toBe("2026-10");
    expect(usageMonth(d, "2026-10-23", "c1")).toBe("2026-11");
    expect(usageMonth(d, "2026-10-30")).toBe("2026-10");
    d.closings["2026-10"] = { at: "x", balance: 0 };
    expect(targetMonth(d, "2026-10-05")).toBe("2026-11");
  });
  it("연간: 기록 없는 달은 비움", () => {
    const a = annual(household(), 2026);
    expect(a.active).toBe(1);
    expect(a.months[0].fixed).toBe(0);
    expect(a.months[9].balance).toBe(2_280_000);
  });
  it("가맹점 규칙 → 지난 기록 순서", () => {
    let d = household();
    expect(suggestFor(d, "커 피")).toMatchObject({ cls: "pocket", by: "history" });
    d = withRule(d, "커피", "house", "카페·간식");
    expect(suggestFor(d, "스타 커피점")).toMatchObject({ cls: "house", category: "카페·간식", by: "rule" });
    expect(guessCategory("CU(씨유)노량진리버파크점")).toBe("카페·간식");
    expect(guessCategory("이마트")).toBe("식비");
  });
});

describe("값 읽기", () => {
  it("금액·날짜·계산식", () => {
    expect(parseAmount("90,000 \t")).toBe(90000);
    expect(parseAmount("(1,200)")).toBe(-1200);
    expect(parseAmount("합계")).toBeNull();
    expect(evalArith("=-11400*5*4")).toBe(-228000);
    expect(evalArith("=C2+SUM(D3:D9)")).toBeNull();
    expect(parseDate("20260918")).toBe("2026-09-18");
    expect(parseDate("2026.9.3")).toBe("2026-09-03");
    expect(parseDate("09/02 ", { year: 2026, month: 9 })).toBe("2026-09-02");
    expect(parseDate("12/28", { year: 2026, month: 1 })).toBe("2025-12-28");
    expect(parseDate("8월27일", { year: 2026, month: 8 })).toBe("2026-08-27");
  });
  it("HTML 표 (가장 안쪽 표, 엔티티)", () => {
    const t = htmlTables("<table><tr><td><table><tr><th>이용일</th><th>가맹점</th></tr><tr><td>2026.10.02</td><td>A&amp;B</td></tr></table></td></tr></table>");
    expect(t[0].rows).toEqual([["이용일", "가맹점"], ["2026.10.02", "A&B"]]);
  });
  it("CP949 CSV", () => {
    const bytes = new Uint8Array([...Buffer.from("날짜,가게,얼마\n2026-10-03,", "utf8")]);
    expect(readTables(bytes, "x.csv")[0].rows[1][0]).toBe("2026-10-03");
  });
});

describe("예전 엑셀 가져오기", () => {
  const head = (a1: string, salary: number, ins: string, saving: number, highway: string) => [
    [a1, null, "수입", "지출"],
    ["월급", "5일", salary],
    [ins, "10일", null, -50000],
    ["청약", "26일", null, saving],
    ["적금"],
    ["용돈", null, null, -300000],
    ["통행료", null, null, { t: "n", f: highway.slice(1) }],
    [],
  ];
  const file = () =>
    xlsx({
      "9월": [
        ...head("26년 9월", 3_000_000, "흥구화재", -100000, "=-1000*5*4"),
        ["무타공", null, null, -100000],
        [],
        ["새마을금고카드"],
        ["넷플릭스", "09/02 ", null, -13500],
        ["네이버페이 ", "2026-09-05", null, -20000, "물조리개"],
        ["삼성카드"],
        ["안녕주유소", "20260824", null, -90000, "주유비"],
        ["무신사", "20260830", null, 10000, "환불"],
        ["연회비", null, null, -5000],
        ["현금사용내용"],
        ["조의금", "9월3일", null, -100000],
      ],
      "10월": [...head("26년 6월", 3_100_000, "흥국화재", 0, "=-1000*5*2"), ["삼성카드"], ["안녕주유소", "20260920", null, -90000], ["안녕주유소", "20260920", null, -90000]],
      카드내용: [["5월 명세서 기준"]],
    });

  it("달마다 숫자, 고정비 묶기·끝내기, 거래 모양", () => {
    const p = parseLegacy(file(), "old.xlsx");
    expect(p.months.map((m) => m.month)).toEqual(["2026-09", "2026-10"]);
    expect(p.skippedSheets).toEqual(["카드내용"]);
    const [sep, oct] = p.months;
    expect(sep.fixedTotal).toBe(170_000);
    const tx = Object.fromEntries(sep.tx.map((t) => [t.merchant, t]));
    expect(tx["무타공"].method).toBe("transfer");
    expect(tx["넷플릭스"]).toMatchObject({ date: "2026-09-02", amount: 13500, issuer: "MG새마을금고" });
    expect(tx["안녕주유소"]).toMatchObject({ date: "2026-08-24", issuer: "삼성카드", category: "교통" });
    expect(tx["무신사"].amount).toBe(-10000);
    expect(tx["연회비"]).toMatchObject({ noDate: true, date: "2026-09-01" });
    expect(tx["조의금"]).toMatchObject({ method: "cash", date: "2026-09-03" });
    expect(sep.balance).toBe(3_000_000 - 170_000 - 300_000 - (100_000 + 13_500 + 20_000 + 90_000 - 10_000 + 5_000 + 100_000));
    expect(oct.balance).toBe(3_100_000 - 60_000 - 300_000 - 180_000);
    const fx = Object.fromEntries(p.fixedCosts.map((f) => [f.name, f]));
    expect(fx["흥국화재"].aliases).toEqual(["흥구화재"]);
    expect(fx["청약"].endMonth).toBe("2026-09");
    expect(fx["통행료"].history).toEqual([{ from: "2026-09", amount: 20000 }, { from: "2026-10", amount: 10000 }]);
    expect(fx["적금"]).toBeUndefined();
  });
  it("넣기: 계산이 엑셀과 같고, 두 번 넣어도 겹치지 않음", () => {
    const p = parseLegacy(file(), "old.xlsx");
    const { data, result } = applyLegacy(emptyData(), p);
    expect(result).toMatchObject({ txAdded: 9, fixedAdded: 3 });
    expect(data.cards.find((c) => c.issuer === "삼성카드")?.cutoff).toBe(22);
    for (const m of p.months) expect(monthSummary(data, m.month).balance).toBe(m.balance);
    const again = applyLegacy(data, p);
    expect(again.result).toMatchObject({ txAdded: 0, txDuplicate: 9, fixedAdded: 0 });
  });
});

describe("카드 명세서 가져오기", () => {
  const H = ["이용일", "이용구분", "가맹점", "이용금액", "총할부금액", "이용혜택", "혜택금액", "개월", "회차", "원금", "이자/수수료"];
  const statement = () =>
    xlsx({
      일시불: [
        ["일시불"], [], H,
        ["20260918", "본 인", "주유소 가", "50,000", "", "", "", "", "", 50000, 0],
        ["20260929", "본 인", "씨유(CU) 어느점", "2,200", "", "", "", "", "", 2200, 0],
        ["20261003", "본 인", "마트 나", "30,000", "", "", "", "", "", 30000, 0],
        ["20261005", "본 인", "마트 나", "-30,000", "", "", "", "", "", -30000, 0],
        ["20261010", "본 인", "가전 매장", "90,000", "", "", "", 3, 2, 30000, 500],
        ["20261023", "본 인", "교통-지하철    0008건 (20261003~20261020)", "10,830", "", "", "", "", "", 10830, 0],
        ["", "", "일시불합계", "", "", "", "", "", "", 63530, 500],
      ],
    });
  const base = () => {
    const d = emptyData();
    d.cards.push({ id: "c1", issuer: "삼성카드", name: "삼성카드", active: true, cutoff: 22 });
    return d;
  };

  it("읽기: 합계 줄 빼고, 할부·취소·용돈 추천", () => {
    const p = previewCard(base(), statement(), "samsungcard_20261105.xlsx", "c1");
    if (p.status !== "ok") throw new Error("mapping");
    expect(p.rows).toHaveLength(6);
    expect(p.issuer).toBe("삼성카드");
    const r = Object.fromEntries(p.rows.map((x) => [`${x.merchant}|${x.amount}`, x]));
    expect(r["가전 매장|30500"]).toMatchObject({ installment: 3, round: 2 });
    expect(r["마트 나|-30000"].canceled).toBe(true);
    expect(r["씨유(CU) 어느점|2200"]).toMatchObject({ cls: "pocket", by: "guess" });
    expect(p.defaultMonth).toBe("2026-10");
  });
  it("넣기: 명세서 달, 규칙 기억, 다시 넣으면 전부 이미 있음", () => {
    let d = base();
    const p = previewCard(d, statement(), "s.xlsx", "c1");
    if (p.status !== "ok") throw new Error();
    const r = applyCard(d, p, { cardId: "c1", mode: "statement", month: M, remember: true, fileName: "s.xlsx" });
    expect(r.added).toBe(6);
    d = r.data;
    expect(d.transactions.every((t) => t.month === M)).toBe(true);
    const p2 = previewCard(d, statement(), "s.xlsx", "c1");
    if (p2.status !== "ok") throw new Error();
    expect(p2.duplicates).toBe(6);
    expect(p2.rows.find((x) => x.merchant.startsWith("씨유"))?.by).toBe("rule");
    // 쓴 날짜로 + 마감일 22 → 23일 사용분은 다음 달
    const p3 = previewCard(base(), statement(), "s.xlsx", "c1");
    if (p3.status !== "ok") throw new Error();
    const r3 = applyCard(base(), p3, { cardId: "c1", mode: "date", remember: false, fileName: "s" });
    expect(r3.data.transactions.find((t) => t.date === "2026-10-23")?.month).toBe("2026-11");
    expect(r3.data.transactions.find((t) => t.date === "2026-09-18")?.month).toBe("2026-09");
  });
  it("사용 기준이면 2회차 할부는 뺌", () => {
    const d = base();
    d.settings.installmentBasis = "usage";
    const p = previewCard(d, statement(), "s.xlsx", "c1");
    expect(p.status === "ok" && p.skippedInstallments).toBe(1);
  });
  it("처음 보는 제목은 칸 고르기, 보안메일은 안내", () => {
    const csv = new TextEncoder().encode("날짜,가게,얼마\n2026-10-03,빵집,4500\n");
    const q = previewCard(base(), csv, "x.csv", "c1");
    expect(q.status).toBe("needs_mapping");
    const p = previewCard(base(), csv, "x.csv", "c1", { date: 0, merchant: 1, amount: 2 });
    expect(p.status === "ok" && p.rows[0].amount).toBe(4500);
    const secure = new TextEncoder().encode("<html><title>하나카드 보안메일</title><script>CryptoJS.AES.decrypt()</script></html>");
    expect(() => previewCard(base(), secure, "hana.html", undefined)).toThrow(/보안메일/);
    const pasted = new TextEncoder().encode("<div>하나카드 보안메일</div><table><tr><th>이용일자</th><th>이용가맹점</th><th>이용금액</th></tr><tr><td>2026.08.14</td><td>가상주유소</td><td>60,000원</td></tr></table>");
    const pp = previewCard(base(), pasted, "붙여넣기.html", undefined);
    expect(pp.status === "ok" && pp.issuer).toBe("하나카드");
  });
});

describe("내보내기·공유", () => {
  it("월 엑셀: 가계부 시트 남은 돈 수식", () => {
    const wb = XLSX.read(monthWorkbook(household(), M), { type: "array", cellFormula: true });
    expect(wb.SheetNames).toEqual(["가계부", "사용내역"]);
    const ws = wb.Sheets["가계부"];
    const cells = Object.entries(ws).filter(([k]) => k[0] !== "!");
    const label = cells.find(([, c]) => (c as XLSX.CellObject).v === "남은 돈")![0];
    const row = Number(label.slice(1));
    expect((ws[`E${row}`] as XLSX.CellObject).f).toBe(`E${row - 2}-E${row - 1}`);
    expect(XLSX.read(yearWorkbook(household(), 2026), { type: "array" }).SheetNames).toEqual(["월별", "항목별"]);
  });
  it("가족 링크 자료: 비밀키 빼고 암호화, 다른 키로는 못 엶", () => {
    const d = household();
    d.settings.share = { key: newShareKey(), createdAt: "x" };
    d.transactions[0].key = "legacy|x";
    const view = publicExport(d);
    expect(view.settings.share).toBeUndefined();
    expect(view.transactions[0].key).toBeUndefined();
    const env = encryptText(JSON.stringify(view), d.settings.share.key);
    const back = JSON.parse(decryptText(env, d.settings.share.key));
    validateData(back);
    expect(monthSummary(back, M).balance).toBe(2_280_000);
    expect(() => decryptText(env, newShareKey())).toThrow(WrongKeyError);
  });
});
