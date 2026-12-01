import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { MonthSwitch, PageHeader } from "../../components/layout/AppShell";
import { Badge, Card, Row, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { allowanceFor, fixedForMonth } from "../../domain/calc";
import { addMonth, amountAt, setAmountFrom } from "../../domain/month";
import { uid, type FixedCost, type Income } from "../../domain/types";
import { monthLabel, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { useMonth } from "../../store/month";

function FixedSheet({ open, onOpenChange, item, month }: { open: boolean; onOpenChange: (o: boolean) => void; item: FixedCost | null; month: string }) {
  const d = useData();
  const { update, toast } = useStore();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [start, setStart] = useState(month);
  const [end, setEnd] = useState("");
  const [memo, setMemo] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [from, setFrom] = useState(month);
  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? "");
    setCategory(item?.category ?? "");
    setStart(item?.startMonth ?? month);
    setEnd(item?.endMonth ?? "");
    setMemo(item?.memo ?? "");
    setAmount(item ? amountAt(item.history, month) : null);
    setFrom(month);
  }, [open, item, month]);

  const save = () => {
    if (!name.trim()) return toast("이름을 넣어 주세요");
    if (amount == null) return toast("금액을 넣어 주세요");
    if (end && end < start) return toast("끝나는 달이 시작보다 빨라요");
    const base: FixedCost = item ?? { id: uid("f"), name: "", startMonth: start, history: [] };
    let history = item ? base.history : [{ from: start, amount }];
    if (item && amountAt(item.history, from) !== amount) history = setAmountFrom(history, from < start ? start : from, amount);
    if (history[0] && history[0].from > start) history = [{ from: start, amount: history[0].amount }, ...history.slice(1)];
    const next: FixedCost = { ...base, name: name.trim(), category: category || undefined, startMonth: start, endMonth: end || undefined, memo: memo.trim() || undefined, history };
    update((x) => ({ ...x, fixedCosts: item ? x.fixedCosts.map((f) => (f.id === item.id ? next : f)) : [...x.fixedCosts, next] }));
    toast("저장했어요");
    onOpenChange(false);
  };
  const remove = () => {
    if (!item) return;
    update((x) => ({ ...x, fixedCosts: x.fixedCosts.filter((f) => f.id !== item.id) }));
    toast("지웠어요");
    onOpenChange(false);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={item ? "고정비 고치기" : "고정비 추가"}
      footer={<div className="flex gap-2">{item && <Button variant="danger" size="lg" onClick={remove}>지우기</Button>}<Button size="lg" className="flex-1" onClick={save}>저장</Button></div>}>
      <div className="grid gap-4">
        <Field label="이름"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 실비보험, 관리비" /></Field>
        <Field label={item ? "금액" : "매달 금액"}><NumberInput value={amount} onChange={setAmount} /></Field>
        {item && <Field label="바뀐 금액은 언제부터?" hint="그 전 달 기록은 그대로 남아요"><TextInput type="month" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="시작 달"><TextInput type="month" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="끝나는 달" hint="비워 두면 계속"><TextInput type="month" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label="항목">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-12 w-full rounded-[12px] bg-fill px-3 text-[16px]">
            <option value="">없음</option>
            {d.settings.categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="메모"><TextInput value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 매월 10일" /></Field>
        {item && item.history.length > 1 && (
          <div className="rounded-[12px] bg-fill px-4 py-3 text-[14px]">
            <p className="mb-1 font-semibold text-ink-2">금액 기록</p>
            {[...item.history].reverse().map((h) => <p key={h.from} className="num flex justify-between"><span>{monthLabel(h.from)}부터</span><span>{won(h.amount)}</span></p>)}
          </div>
        )}
        <p className="text-[13px] text-ink-3">더 이상 안 내는 건 지우지 말고 '끝나는 달'을 넣어 주세요. 지난 달 계산이 그대로 남아요.</p>
      </div>
    </Sheet>
  );
}

function IncomeSheet({ open, onOpenChange, month }: { open: boolean; onOpenChange: (o: boolean) => void; month: string }) {
  const { update, toast } = useStore();
  const [amount, setAmount] = useState<number | null>(null);
  const [memo, setMemo] = useState("");
  const [kind, setKind] = useState<Income["kind"]>("bonus");
  useEffect(() => {
    if (open) {
      setAmount(null);
      setMemo("");
    }
  }, [open]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="상여금·기타 수입"
      footer={<Button size="lg" block onClick={() => {
        if (!amount) return toast("금액을 넣어 주세요");
        update((x) => ({ ...x, incomes: [...x.incomes, { id: uid("i"), month, kind, amount, memo: memo.trim() || undefined }] }));
        onOpenChange(false);
      }}>추가</Button>}>
      <div className="grid gap-4">
        <div className="flex gap-2">
          {(["bonus", "other"] as const).map((k) => <Button key={k} size="md" variant={kind === k ? "primary" : "secondary"} onClick={() => setKind(k)}>{k === "bonus" ? "상여금" : "기타 수입"}</Button>)}
        </div>
        <NumberInput big value={amount} onChange={setAmount} autoFocus />
        <Field label="메모"><TextInput value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 명절 상여, 중고거래" /></Field>
      </div>
    </Sheet>
  );
}

export function FixedPage() {
  const d = useData();
  const { canEdit, update, toast } = useStore();
  const { month, step } = useMonth();
  const [edit, setEdit] = useState<FixedCost | null>(null);
  const [adding, setAdding] = useState(false);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [allowOpen, setAllowOpen] = useState(false);
  const [allowAmt, setAllowAmt] = useState<number | null>(null);
  const salary = d.incomes.find((i) => i.month === month && i.kind === "salary");
  const prevSalary = d.incomes.find((i) => i.month === addMonth(month, -1) && i.kind === "salary");
  const [salaryInput, setSalaryInput] = useState<number | null>(salary?.amount ?? null);
  useEffect(() => setSalaryInput(salary?.amount ?? null), [month, salary?.amount]);
  const others = d.incomes.filter((i) => i.month === month && i.kind !== "salary");
  const active = fixedForMonth(d, month);
  const inactive = d.fixedCosts.filter((f) => !active.some((a) => a.id === f.id));
  const allowance = allowanceFor(d, month);

  const saveSalary = () => {
    update((x) => ({ ...x, incomes: [...x.incomes.filter((i) => !(i.month === month && i.kind === "salary")), ...(salaryInput ? [{ id: uid("i"), month, kind: "salary" as const, amount: salaryInput }] : [])] }));
    toast("월급을 저장했어요");
  };

  return (
    <>
      <PageHeader title="매달" sub="월급 · 용돈 · 고정비" right={<MonthSwitch month={month} step={step} />} />
      <Card className="mb-3">
        <SectionTitle>{Number(month.slice(5))}월 월급 <span className="text-[13px] font-normal text-ink-3">실수령액</span></SectionTitle>
        {canEdit ? (
          <div className="flex gap-2">
            <NumberInput className="flex-1" value={salaryInput} onChange={setSalaryInput} placeholder={prevSalary ? `지난달 ${prevSalary.amount.toLocaleString("ko-KR")}` : "0"} />
            <Button size="lg" onClick={saveSalary}>저장</Button>
          </div>
        ) : <p className="num text-[22px] font-bold">{won(salary?.amount ?? 0)}</p>}
        {canEdit && !salary && prevSalary && <Button size="sm" variant="soft" className="mt-2" onClick={() => { setSalaryInput(prevSalary.amount); }}>지난달과 같게 ({won(prevSalary.amount)})</Button>}
        <div className="mt-4">
          {others.map((i) => (
            <Row key={i.id} title={i.kind === "bonus" ? "상여금" : "기타 수입"} sub={i.memo} right={
              <div className="flex items-center gap-2"><b className="num text-in">+{won(i.amount)}</b>{canEdit && <Button size="sm" variant="ghost" onClick={() => update((x) => ({ ...x, incomes: x.incomes.filter((y) => y.id !== i.id) }))}>지우기</Button>}</div>
            } />
          ))}
          {canEdit && <Button size="md" variant="secondary" onClick={() => setIncomeOpen(true)}><Plus size={17} /> 상여금·기타 수입</Button>}
        </div>
      </Card>

      <Card className="mb-3">
        <SectionTitle right={canEdit && <Button size="sm" variant="soft" onClick={() => { setAllowAmt(allowance || null); setAllowOpen(true); }}>바꾸기</Button>}>용돈</SectionTitle>
        <p className="num text-[24px] font-bold">{won(allowance)}</p>
        <p className="mt-1 text-[13px] text-ink-3">{d.allowances.length ? [...d.allowances].reverse().map((a) => `${monthLabel(a.from)}부터 ${won(a.amount)}`).join(" · ") : "아직 정하지 않았어요"}</p>
      </Card>

      <Card>
        <SectionTitle right={canEdit && <Button size="sm" onClick={() => setAdding(true)}><Plus size={16} /> 추가</Button>}>
          고정비 <span className="num text-[15px] font-normal text-ink-3">{won(active.reduce((a, f) => a + f.amount, 0))}</span>
        </SectionTitle>
        {active.map((f) => (
          <Row key={f.id} onClick={canEdit ? () => setEdit(f) : undefined} title={f.name}
            sub={[f.category, f.memo, f.history.length > 1 ? `금액 변경 ${f.history.length - 1}번` : ""].filter(Boolean).join(" · ") || undefined}
            right={<b className="num">{won(f.amount)}</b>} />
        ))}
        {!active.length && <p className="py-6 text-center text-[15px] text-ink-3">이 달에 해당하는 고정비가 없어요.</p>}
        {inactive.length > 0 && (
          <details className="mt-2">
            <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-semibold text-ink-3">이 달엔 없는 고정비 {inactive.length}개</summary>
            {inactive.map((f) => (
              <Row key={f.id} onClick={canEdit ? () => setEdit(f) : undefined} title={<span className="text-ink-3">{f.name}</span>}
                sub={`${monthLabel(f.startMonth)}부터${f.endMonth ? ` ${monthLabel(f.endMonth)}까지` : ""}`} right={<Badge>끝남</Badge>} />
            ))}
          </details>
        )}
      </Card>

      <FixedSheet open={adding || !!edit} onOpenChange={(o) => { if (!o) { setAdding(false); setEdit(null); } }} item={edit} month={month} />
      <IncomeSheet open={incomeOpen} onOpenChange={setIncomeOpen} month={month} />
      <Sheet open={allowOpen} onOpenChange={setAllowOpen} title="용돈 바꾸기" description={`${monthLabel(month)}부터 새 금액이 적용돼요. 그 전 달은 그대로예요.`}
        footer={<Button size="lg" block onClick={() => { if (allowAmt == null) return; update((x) => ({ ...x, allowances: setAmountFrom(x.allowances, month, allowAmt) })); setAllowOpen(false); toast("용돈을 저장했어요"); }}>저장</Button>}>
        <NumberInput big value={allowAmt} onChange={setAllowAmt} autoFocus />
      </Sheet>
    </>
  );
}
