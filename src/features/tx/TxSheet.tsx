import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import { Field, NumberInput, TextInput } from "../../components/ui/form";
import { Segmented } from "../../components/ui/basics";
import { Sheet } from "../../components/ui/sheet";
import { cardLabel, suggestFor, targetMonth } from "../../domain/calc";
import { guessCategory } from "../../domain/categorize";
import { today } from "../../domain/month";
import { uid, type Cls, type Method, type Tx } from "../../domain/types";
import { monthLabel } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

type Pay = "cash" | "transfer" | `card:${string}`;

/** 쓴 돈 넣기·고치기 (현금·이체·카드) */
export function TxSheet({ open, onOpenChange, edit, month }: { open: boolean; onOpenChange: (o: boolean) => void; edit?: Tx | null; month: string }) {
  const data = useData();
  const { update, toast } = useStore();
  const cards = data.cards.filter((c) => c.active || c.id === edit?.cardId);
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState<number | null>(null);
  const [refund, setRefund] = useState(false);
  const [merchant, setMerchant] = useState("");
  const [pay, setPay] = useState<Pay>("cash");
  const [cls, setCls] = useState<Cls>("house");
  const [category, setCategory] = useState<string | undefined>();
  const [memo, setMemo] = useState("");
  const [touchedCat, setTouchedCat] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (edit) {
      setDate(edit.date);
      setAmount(Math.abs(edit.amount));
      setRefund(edit.amount < 0);
      setMerchant(edit.merchant);
      setPay(edit.method === "card" ? `card:${edit.cardId}` : edit.method);
      setCls(edit.cls ?? "house");
      setCategory(edit.category);
      setMemo(edit.memo ?? "");
      setTouchedCat(true);
    } else {
      const t = today();
      setDate(t.startsWith(month) ? t : `${month}-01`);
      setAmount(null);
      setRefund(false);
      setMerchant("");
      setMemo("");
      setCategory(undefined);
      setTouchedCat(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, edit]);

  // 가맹점 이름으로 분류·항목 짐작 (직접 고르기 전까지)
  useEffect(() => {
    if (edit || touchedCat || !merchant.trim()) return;
    const s = suggestFor(data, merchant);
    if (s.by) {
      if (s.cls) setCls(s.cls);
      setCategory(s.category);
    } else setCategory(guessCategory(merchant));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchant]);

  const save = (more: boolean) => {
    if (!amount) return toast("금액을 넣어 주세요");
    if (!merchant.trim()) return toast("어디에 썼는지 넣어 주세요");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return toast("날짜를 확인해 주세요");
    const method: Method = pay.startsWith("card:") ? "card" : (pay as Method);
    const cardId = method === "card" ? pay.slice(5) : undefined;
    const tx: Tx = {
      id: edit?.id ?? uid("t"),
      date,
      month: edit && edit.date === date && edit.cardId === cardId ? edit.month : targetMonth(data, date, cardId),
      merchant: merchant.trim(),
      amount: (refund ? -1 : 1) * amount,
      method,
      cardId,
      cls,
      category,
      memo: memo.trim() || undefined,
      source: edit?.source,
      key: edit?.key,
    };
    update((d) => ({ ...d, transactions: edit ? d.transactions.map((t) => (t.id === edit.id ? tx : t)) : [...d.transactions, tx] }));
    toast(tx.month !== month ? `${monthLabel(tx.month)} 가계부에 넣었어요` : edit ? "고쳤어요" : "저장했어요");
    if (more) {
      setAmount(null);
      setMerchant("");
      setMemo("");
      setCategory(undefined);
      setTouchedCat(false);
    } else onOpenChange(false);
  };

  const remove = () => {
    if (!edit) return;
    update((d) => ({ ...d, transactions: d.transactions.filter((t) => t.id !== edit.id) }));
    toast("지웠어요");
    onOpenChange(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={edit ? "쓴 돈 고치기" : "쓴 돈 넣기"}
      footer={
        <div className="flex gap-2">
          {edit ? (
            <Button variant="danger" size="lg" onClick={remove}>지우기</Button>
          ) : (
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => save(true)}>저장하고 하나 더</Button>
          )}
          <Button size="lg" className="flex-1" onClick={() => save(false)}>{edit ? "저장" : "저장"}</Button>
        </div>
      }
    >
      <div className="grid gap-4">
        <div>
          <NumberInput big value={amount} onChange={setAmount} autoFocus={!edit} />
          <label className="mt-2 flex min-h-10 items-center gap-2 text-[14px] text-ink-2">
            <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} className="h-5 w-5 accent-brand" /> 취소·환불 (빼기)
          </label>
        </div>
        <Field label="어디에 썼나요">
          <TextInput value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="예: 동네 시장, 조의금" maxLength={100} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="날짜">
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="결제">
            <select value={pay} onChange={(e) => setPay(e.target.value as Pay)} className="h-12 w-full rounded-[12px] bg-fill px-3 text-[16px] outline-none focus:ring-2 focus:ring-brand">
              <option value="cash">현금</option>
              <option value="transfer">계좌이체</option>
              {cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{cardLabel(c)}</option>)}
            </select>
          </Field>
        </div>
        <Field label="분류">
          <Segmented<Cls> value={cls} onChange={(v) => { setCls(v); setTouchedCat(true); }} options={[{ value: "house", label: "가계 지출" }, { value: "pocket", label: "용돈" }]} />
        </Field>
        <Field label="항목">
          <div className="flex flex-wrap gap-1.5">
            {data.settings.categories.map((c) => (
              <button key={c} type="button" onClick={() => { setCategory(category === c ? undefined : c); setTouchedCat(true); }}
                className={"h-9 rounded-full px-3 text-[14px] font-semibold " + (category === c ? "bg-ink text-white" : "bg-fill text-ink-2")}>
                {c}
              </button>
            ))}
          </div>
        </Field>
        <Field label="비고">
          <TextInput value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={200} />
        </Field>
      </div>
    </Sheet>
  );
}
