import { FileSpreadsheet, Plus, ReceiptText } from "lucide-react";
import { useState } from "react";
import { MonthSwitch, PageHeader } from "../../components/layout/AppShell";
import { Card, EmptyState } from "../../components/ui/basics";
import { Chip } from "../../components/ui/form";
import { Button } from "../../components/ui/button";
import { methodLabel, txOfMonth, withRule } from "../../domain/calc";
import type { Cls, Tx } from "../../domain/types";
import { cn, shortDate, signedWon, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { useMonth } from "../../store/month";
import { CardImportSheet } from "./CardImportSheet";
import { TxSheet } from "./TxSheet";

type Filter = "all" | "card" | "cash" | "transfer" | "pocket" | "none";

export function TxPage() {
  const data = useData();
  const { canEdit, update, toast } = useStore();
  const { month, step } = useMonth();
  const [filter, setFilter] = useState<Filter>("all");
  const [edit, setEdit] = useState<Tx | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const closed = !!data.closings[month];
  const all = txOfMonth(data, month).reverse();
  const list = all.filter((t) =>
    filter === "all" ? true : filter === "pocket" ? t.cls === "pocket" : filter === "none" ? !t.cls : t.method === filter,
  );
  const total = list.reduce((a, t) => a + t.amount, 0);
  const byDate = new Map<string, Tx[]>();
  for (const t of list) byDate.set(t.date, [...(byDate.get(t.date) ?? []), t]);

  const setCls = (t: Tx, cls: Cls) => {
    if (closed) return toast("확정한 달이에요. 결산에서 확정을 푼 뒤 고쳐 주세요");
    update((d) => ({ ...withRule(d, t.merchant, cls, t.category), transactions: d.transactions.map((x) => (x.id === t.id ? { ...x, cls } : x)) }));
  };

  return (
    <>
      <PageHeader title="쓴 돈" sub={`${all.length}건 · ${won(all.reduce((a, t) => a + t.amount, 0))}`} right={<MonthSwitch month={month} step={step} />} />
      {canEdit && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Button size="lg" onClick={() => (closed ? toast("확정한 달이에요. 새로 넣는 건 다음 달로 들어가요") : null, setAdding(true))}><Plus size={19} /> 쓴 돈 넣기</Button>
          <Button size="lg" variant="soft" onClick={() => setImporting(true)}><FileSpreadsheet size={19} /> 카드 명세서</Button>
        </div>
      )}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {([["all", "전체"], ["card", "카드"], ["cash", "현금"], ["transfer", "이체"], ["pocket", "용돈만"], ["none", "미분류"]] as [Filter, string][]).map(([v, l]) => (
          <Chip key={v} on={filter === v} onClick={() => setFilter(v)}>{l}</Chip>
        ))}
      </div>
      {closed && <p className="mb-3 rounded-[14px] bg-brand-soft px-4 py-3 text-[14px] text-brand-strong">이 달은 결산을 확정했어요. 고치려면 결산에서 확정을 풀어 주세요.</p>}
      <Card className="px-4 py-2">
        {list.length ? (
          <>
            {[...byDate].map(([date, txs]) => (
              <div key={date}>
                <p className="pt-3 pb-1 text-[13px] font-semibold text-ink-3">{shortDate(date)}</p>
                {txs.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 py-2">
                    <button className="min-w-0 flex-1 text-left" disabled={!canEdit || closed} onClick={() => setEdit(t)}>
                      <div className="truncate text-[16px] font-semibold">{t.merchant}</div>
                      <div className="truncate text-[13px] text-ink-3">
                        {methodLabel(data, t)}{t.category ? ` · ${t.category}` : ""}{t.memo ? ` · ${t.memo}` : ""}{t.month !== t.date.slice(0, 7) ? " · 명세서 달" : ""}
                      </div>
                    </button>
                    {canEdit ? (
                      <div className="flex shrink-0 gap-1">
                        {(["house", "pocket"] as Cls[]).map((c) => (
                          <button key={c} onClick={() => setCls(t, c)} className={cn("h-8 rounded-full px-2.5 text-[12px] font-semibold", t.cls === c ? "bg-brand text-white" : "bg-fill text-ink-3")}>
                            {c === "house" ? "가계" : "용돈"}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[12px] text-ink-3">{t.cls === "pocket" ? "용돈" : "가계"}</span>
                    )}
                    <b className={cn("num w-[92px] shrink-0 text-right text-[15px]", t.amount < 0 && "text-in")}>{signedWon(t.amount).replace("+", "")}</b>
                  </div>
                ))}
              </div>
            ))}
            <p className="num border-t border-line py-3 text-right text-[15px] font-bold">합계 {won(total)}</p>
          </>
        ) : (
          <EmptyState icon={<ReceiptText />} title="이 달 내역이 없어요" body={canEdit ? "현금으로 쓴 건 '쓴 돈 넣기', 카드는 '카드 명세서'로 한 번에 넣어요." : undefined} />
        )}
      </Card>
      <p className="mt-2 px-1 text-[13px] text-ink-3">가계·용돈을 바꾸면 그 가맹점은 다음부터 자동으로 같은 분류가 돼요.</p>
      <TxSheet open={adding || !!edit} onOpenChange={(o) => { if (!o) { setAdding(false); setEdit(null); } }} edit={edit} month={month} />
      <CardImportSheet open={importing} onOpenChange={setImporting} />
    </>
  );
}
