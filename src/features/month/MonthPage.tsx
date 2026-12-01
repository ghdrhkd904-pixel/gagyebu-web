import { ChevronDown, FileSpreadsheet, ImageDown, Lock, Printer, Unlock } from "lucide-react";
import { useRef, useState } from "react";
import { MonthSwitch, PageHeader } from "../../components/layout/AppShell";
import { Badge, Card, Segmented, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { annual, categoryCompare, methodLabel, monthSummary } from "../../domain/calc";
import { monthWorkbook, yearWorkbook } from "../../domain/excelExport";
import type { AppData, Tx } from "../../domain/types";
import { paperToPng, sharePng } from "../../lib/exporting";
import { cn, monthShort, num, signedWon, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { useMonth } from "../../store/month";
import { downloadFile } from "../../store/storage";
import { Envelope } from "../home/HomePage";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function Line({ label, sign, amount, note, children }: { label: string; sign: 1 | -1; amount: number; note?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-line last:border-0">
      <button disabled={!children} onClick={() => setOpen(!open)} className="flex min-h-[52px] w-full items-center gap-2 text-left">
        {children && <ChevronDown size={18} className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")} />}
        <span className="flex-1 text-[16px]">{label}{note && <span className="ml-1.5 text-[13px] text-ink-3">{note}</span>}</span>
        <b className={cn("num text-[16px]", sign < 0 && amount ? "text-out" : "")}>{amount ? `${sign < 0 ? "−" : "+"}${won(amount)}` : "0원"}</b>
      </button>
      {open && <div className="pb-3 pl-6">{children}</div>}
    </div>
  );
}

const TxList = ({ d, txs }: { d: AppData; txs: Tx[] }) => (
  <ul className="flex flex-col gap-1.5">
    {txs.map((t) => (
      <li key={t.id} className="flex gap-3 text-[14px]">
        <span className="num w-12 shrink-0 text-ink-3">{t.date.slice(5).replace("-", "/")}</span>
        <span className="min-w-0 flex-1 truncate">{t.merchant}<span className="text-ink-3"> · {methodLabel(d, t)}</span></span>
        <span className="num shrink-0">{signedWon(t.amount).replace("+", "")}</span>
      </li>
    ))}
    {!txs.length && <li className="text-[14px] text-ink-3">없어요.</li>}
  </ul>
);

/** 카톡으로 보낼 한 장 (540px 지면 → 1080px PNG) */
function Paper({ d, month }: { d: AppData; month: string }) {
  const s = monthSummary(d, month);
  const cats = categoryCompare(d, month).slice(0, 6);
  const max = Math.max(...cats.map((c) => c.amount), 1);
  return (
    <div className="report-paper w-[540px] bg-white p-7 text-ink">
      <p className="text-[24px] font-extrabold">{month.slice(0, 4)}년 {Number(month.slice(5))}월 가계 결산</p>
      <p className="mt-0.5 text-[13px] text-ink-3">{s.closed ? `확정 ${s.closed.at.slice(0, 10)}` : "확정 전"} · 우리집 가계부</p>
      <div className="mt-5 rounded-[18px] bg-brand-soft p-5">
        <p className="text-[14px] font-semibold text-ink-2">이번 달 남은 돈</p>
        <p className={cn("num text-[38px] font-extrabold", s.balance < 0 ? "text-out" : "text-brand")}>{won(s.balance)}</p>
      </div>
      <div className="mt-4"><Envelope income={s.income} fixed={s.fixedTotal} allowance={s.allowance} house={s.houseTotal} balance={s.balance} /></div>
      <table className="mt-5 w-full text-[15px]">
        <tbody>
          {[["수입", s.income, 1], ["고정비", s.fixedTotal, -1], ["용돈", s.allowance, -1], ["가계 지출", s.houseTotal, -1]].map(([l, v, sg]) => (
            <tr key={l as string} className="border-b border-line"><td className="py-1.5">{l}</td><td className={cn("num py-1.5 text-right", (sg as number) < 0 && "text-out")}>{(sg as number) < 0 ? "−" : "+"}{won(v as number)}</td></tr>
          ))}
          <tr><td className="pt-2 font-bold">남은 돈</td><td className="num pt-2 text-right font-bold">{won(s.balance)}</td></tr>
        </tbody>
      </table>
      {cats.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-[15px] font-bold">많이 쓴 항목</p>
          {cats.map((c) => (
            <div key={c.name} className="mb-2">
              <div className="flex justify-between text-[14px]"><span>{c.name}{c.rising && <span className="ml-1 text-[12px] font-bold text-out">늘었어요</span>}</span><b className="num">{won(c.amount)}</b></div>
              <div className="mt-1 h-2 rounded-full bg-fill"><div className={cn("h-full rounded-full", c.rising ? "bg-out" : "bg-brand")} style={{ width: `${(Math.max(0, c.amount) / max) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-[14px] text-ink-2">용돈 {won(s.allowance)} 중 {won(s.pocketUsed)} 썼어요 · {s.allowance - s.pocketUsed < 0 ? `${won(s.pocketUsed - s.allowance)} 초과` : `${won(s.allowance - s.pocketUsed)} 남음`}</p>
    </div>
  );
}

function Annual() {
  const d = useData();
  const { month } = useMonth();
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const a = annual(d, year);
  const maxCat = Math.max(...a.categories.map((c) => c.total), 1);
  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button size="sm" variant="secondary" onClick={() => setYear(year - 1)}>‹</Button>
          <b className="num px-2 text-[18px]">{year}년</b>
          <Button size="sm" variant="secondary" onClick={() => setYear(year + 1)}>›</Button>
        </div>
        <Button size="sm" variant="soft" onClick={() => downloadFile(`가계부_${year}년.xlsx`, yearWorkbook(d, year), XLSX_TYPE)}><FileSpreadsheet size={16} /> 엑셀</Button>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3">
        {[["수입", a.total.income], ["남은 돈 합계", a.total.balance], ["가계 지출", a.total.house], ["월평균 지출", a.active ? Math.round((a.total.fixed + a.total.house) / a.active) : 0]].map(([l, v]) => (
          <Card key={l as string} className="p-4"><p className="text-[14px] text-ink-3">{l}</p><p className="num mt-1 text-[20px] font-bold">{won(v as number)}</p></Card>
        ))}
      </div>
      <Card className="mb-3 overflow-x-auto px-3">
        <table className="w-full min-w-[460px] text-[14px]">
          <thead><tr className="text-[12px] text-ink-3"><th className="py-2 text-left">월</th><th className="text-right">수입</th><th className="text-right">고정비·용돈</th><th className="text-right">가계 지출</th><th className="text-right">남은 돈</th></tr></thead>
          <tbody>
            {a.months.map((m) => (
              <tr key={m.month} className={cn("border-t border-line", !m.recorded && "text-ink-4")}>
                <td className="py-2">{monthShort(m.month)}{m.closed && <Lock size={12} className="ml-1 inline text-brand" />}</td>
                <td className="num text-right text-in">{num(m.income)}</td><td className="num text-right">{num(m.fixed)}</td><td className="num text-right">{num(m.house)}</td>
                <td className={cn("num text-right font-semibold", m.balance < 0 && "text-out")}>{num(m.balance)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink font-bold"><td className="py-2">합계</td><td className="num text-right">{num(a.total.income)}</td><td className="num text-right">{num(a.total.fixed)}</td><td className="num text-right">{num(a.total.house)}</td><td className="num text-right">{num(a.total.balance)}</td></tr>
          </tbody>
        </table>
      </Card>
      <Card>
        <SectionTitle>항목별 1년</SectionTitle>
        {a.categories.map((c) => (
          <div key={c.name} className="mb-3">
            <div className="flex justify-between text-[15px]"><span>{c.name}</span><b className="num">{won(c.total)}</b></div>
            <div className="mt-1 h-2 rounded-full bg-fill"><div className="h-full rounded-full bg-brand" style={{ width: `${(Math.max(0, c.total) / maxCat) * 100}%` }} /></div>
          </div>
        ))}
        {!a.categories.length && <p className="py-6 text-center text-ink-3">내역이 없어요.</p>}
      </Card>
    </>
  );
}

export function MonthPage() {
  const d = useData();
  const { canEdit, update, toast } = useStore();
  const { month, step } = useMonth();
  const [tab, setTab] = useState<"month" | "year">("month");
  const s = monthSummary(d, month);
  const paper = useRef<HTMLDivElement>(null);
  const changed = s.closed && s.closed.balance !== s.balance;

  const close = () => {
    update((x) => ({ ...x, closings: { ...x.closings, [month]: { at: new Date().toISOString(), balance: s.balance } } }));
    toast("결산을 확정했어요. 이 달 거래는 이제 고칠 수 없어요");
  };
  const reopen = () => {
    update((x) => {
      const c = { ...x.closings };
      delete c[month];
      return { ...x, closings: c };
    });
    toast("확정을 풀었어요");
  };
  const image = async () => {
    if (!paper.current) return;
    const r = await sharePng(await paperToPng(paper.current), `가계부_${month}_결산.png`, `${month} 가계 결산`);
    if (r === "downloaded") toast("이미지를 저장했어요");
  };

  return (
    <>
      <PageHeader title="결산" right={tab === "month" ? <MonthSwitch month={month} step={step} /> : undefined} />
      <Segmented className="mb-4" value={tab} onChange={setTab} options={[{ value: "month", label: "이번 달" }, { value: "year", label: "1년" }]} />
      {tab === "year" ? (
        <Annual />
      ) : (
        <>
          <Card className="mb-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-medium text-ink-3">{Number(month.slice(5))}월 남은 돈</p>
              {s.closed ? <Badge tone="brand"><Lock size={13} /> 확정 {s.closed.at.slice(5, 10).replace("-", "/")}</Badge> : <Badge>계산 중</Badge>}
            </div>
            <p className={cn("num mt-1 text-[38px] font-extrabold", s.balance < 0 ? "text-out" : "text-ink")}>{won(s.balance)}</p>
            {changed && <p className="mt-1 rounded-[12px] bg-warn-soft px-3 py-2 text-[14px]">확정한 뒤 내용이 바뀌었어요 (확정 때 {won(s.closed!.balance)}). 확정을 풀고 다시 확정해 주세요.</p>}
            <div className="mt-3">
              <Line label="월급 + 기타 수입" sign={1} amount={s.income}>
                <ul className="text-[14px]">{s.incomes.map((i) => <li key={i.id} className="flex justify-between"><span>{i.kind === "salary" ? "월급" : i.kind === "bonus" ? "상여금" : i.memo || "기타 수입"}</span><span className="num">{won(i.amount)}</span></li>)}{!s.incomes.length && <li className="text-ink-3">없어요.</li>}</ul>
              </Line>
              <Line label="고정비" sign={-1} amount={s.fixedTotal}>
                <ul className="text-[14px]">{s.fixed.map((f) => <li key={f.id} className="flex justify-between"><span>{f.name}</span><span className="num">{won(f.amount)}</span></li>)}</ul>
              </Line>
              <Line label="이번 달 용돈" sign={-1} amount={s.allowance} note={`용돈으로 쓴 ${won(s.pocketUsed)}은 여기 안에서`} />
              <Line label="가계 지출 (카드·현금·이체)" sign={-1} amount={s.houseTotal}><TxList d={d} txs={s.house} /></Line>
            </div>
            <div className="mt-2 flex items-center justify-between border-t-2 border-ink pt-3 text-[18px] font-bold"><span>남은 돈</span><span className="num">{won(s.balance)}</span></div>
            {s.unclassified > 0 && <p className="mt-2 text-[13px] text-warn">분류 안 한 거래 {s.unclassified}건은 가계 지출로 계산했어요.</p>}
            {canEdit && (
              <div className="mt-4">
                {s.closed ? (
                  <Button variant="secondary" size="md" block onClick={reopen}><Unlock size={17} /> 확정 풀기 (고치기)</Button>
                ) : (
                  <Button size="lg" block onClick={close} disabled={!s.recorded}><Lock size={18} /> {Number(month.slice(5))}월 결산 확정하기</Button>
                )}
                <p className="mt-2 text-[13px] text-ink-3">확정하면 숫자가 고정되고 그 달 거래는 고칠 수 없어요. 늦게 넣는 거래는 다음 달로 들어가요.</p>
              </div>
            )}
          </Card>

          <Card className="mb-3">
            <SectionTitle>용돈 쓴 곳 <span className="text-[14px] font-normal text-ink-3">{s.pocket.length}건 · {won(s.pocketUsed)}</span></SectionTitle>
            <TxList d={d} txs={s.pocket} />
          </Card>

          <Card>
            <SectionTitle>내보내기·보내기</SectionTitle>
            <div className="grid grid-cols-3 gap-2">
              <Button variant="soft" size="md" onClick={image}><ImageDown size={17} /> 이미지</Button>
              <Button variant="secondary" size="md" onClick={() => downloadFile(`가계부_${month}.xlsx`, monthWorkbook(d, month), XLSX_TYPE)}><FileSpreadsheet size={17} /> 엑셀</Button>
              <Button variant="secondary" size="md" onClick={() => window.print()}><Printer size={17} /> PDF</Button>
            </div>
            <p className="mt-2 text-[13px] text-ink-3">이미지는 휴대폰이면 카카오톡으로 바로 보낼 수 있어요. 아내분께 항상 최신 내용을 보여 주려면 설정 → 가족 링크.</p>
            <div className="mt-4 overflow-x-auto rounded-[14px] border border-line">
              <div ref={paper} data-print-root className="w-[540px]"><Paper d={d} month={month} /></div>
            </div>
            <p className="mt-1 text-[12px] text-ink-4">↑ 이미지·PDF 로 나가는 모양</p>
          </Card>
        </>
      )}
    </>
  );
}
