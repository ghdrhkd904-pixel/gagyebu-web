import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { emptyData, type AppData } from "../../domain/types";
import { applyLegacy, parseLegacy, type LegacyPlan } from "../../import/legacy";
import { cn, monthLabel, num, won } from "../../lib/format";
import { useStore } from "../../store/AppStore";

/** 예전 엑셀 가계부 가져오기: 파일 → 달마다 숫자(엑셀 남은 돈과 비교) → 가져오기 */
export function LegacySheet({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const { data, update, replace, toast } = useStore();
  const [plan, setPlan] = useState<LegacyPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) {
      setPlan(null);
      setError(null);
    }
  }, [open]);

  const read = async (f?: File | null) => {
    if (!f) return;
    setError(null);
    try {
      setPlan(parseLegacy(new Uint8Array(await f.arrayBuffer()), f.name));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const go = () => {
    if (!plan) return;
    let msg = "";
    const run = (d: AppData) => {
      const { data: next, result: r } = applyLegacy(d, plan);
      msg = `${r.months.length}달 · 거래 ${r.txAdded}건 · 고정비 ${r.fixedAdded}개를 가져왔어요${r.txDuplicate ? ` (이미 있던 ${r.txDuplicate}건 건너뜀)` : ""}`;
      return next;
    };
    if (data) update(run);
    else replace(run(emptyData()));
    setTimeout(() => toast(msg), 0);
    onOpenChange(false);
    onDone?.();
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="예전 엑셀 가계부 가져오기" description="'4월', '10월'처럼 달마다 시트가 있는 엑셀(.xlsx)에서 월급·고정비·용돈·카드/현금 내역을 가져와요."
      className="md:w-[640px]" footer={plan && <Button size="lg" block onClick={go}>{plan.months.length}달 가져오기</Button>}>
      <button onClick={() => file.current?.click()} className="flex min-h-[72px] w-full flex-col items-center justify-center rounded-[14px] border-2 border-dashed border-line text-[15px] text-ink-3">
        <FileUp size={20} /><span className="mt-1 font-semibold text-ink-2">{plan?.fileName || "엑셀 파일 고르기"}</span>
      </button>
      <input ref={file} type="file" hidden accept=".xlsx,.xls" onChange={(e) => void read(e.target.files?.[0])} />
      {error && <p className="mt-3 rounded-[12px] bg-out-soft px-4 py-3 text-[14px] text-out">{error}</p>}
      {plan && (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[14px]">
              <thead><tr className="text-[12px] text-ink-3"><th className="py-1.5 text-left">달</th><th className="text-right">월급</th><th className="text-right">고정비</th><th className="text-right">내역</th><th className="text-right">남은 돈</th><th className="text-right">엑셀과</th></tr></thead>
              <tbody>
                {plan.months.map((m) => (
                  <tr key={m.month} className="border-t border-line">
                    <td className="py-2">{monthLabel(m.month)}</td>
                    <td className="num text-right">{num(m.salary)}</td>
                    <td className="num text-right">{num(m.fixedTotal)}</td>
                    <td className="num text-right">{m.tx.length}건</td>
                    <td className="num text-right font-semibold">{num(m.balance)}</td>
                    <td className={cn("text-right font-semibold", m.excelBalance == null ? "text-ink-4" : m.excelBalance === m.balance ? "text-ok" : "text-out")}>
                      {m.excelBalance == null ? "-" : m.excelBalance === m.balance ? "✓ 같음" : won(m.excelBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-ink-2">
            <li>고정비 {plan.fixedCosts.length}개: {plan.fixedCosts.map((f) => f.name).join(", ")}</li>
            {plan.fixedCosts.some((f) => f.endMonth) && <li className="text-ink-3">끝난 고정비: {plan.fixedCosts.filter((f) => f.endMonth).map((f) => `${f.name} ${monthLabel(f.endMonth!)}까지`).join(", ")}</li>}
            {plan.fixedCosts.some((f) => f.aliases.length) && <li className="text-ink-3">이름이 조금 달라도 하나로: {plan.fixedCosts.filter((f) => f.aliases.length).map((f) => `${f.aliases.join(", ")} → ${f.name}`).join(" / ")}</li>}
            <li>용돈: {plan.allowances.map((a) => `${monthLabel(a.from)}부터 ${won(a.amount)}`).join(", ") || "없음"}</li>
            <li>사용내역은 모두 <b>가계 지출</b>로, 시트의 달(명세서 기준)에 넣어요. 날짜 없는 줄은 그 달 1일로.</li>
            {plan.skippedSheets.length > 0 && <li className="text-ink-3">건너뛴 시트: {plan.skippedSheets.join(", ")}</li>}
            {plan.warnings.map((w) => <li key={w} className="text-out">{w}</li>)}
          </ul>
        </>
      )}
    </Sheet>
  );
}
