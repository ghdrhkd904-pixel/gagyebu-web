import { FileUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Field, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { cardLabel } from "../../domain/calc";
import { uid, type Cls, type Month } from "../../domain/types";
import { applyCard, FIELD_LABELS, issuerHint, previewCard, REQUIRED, type CardPreview, type Field as F, type Mapping } from "../../import/card";
import { cn, monthLabel, signedWon, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { useMonth } from "../../store/month";

type Src = { bytes: Uint8Array; name: string; hint: string };

/** 카드 명세서 가져오기: 카드 고르기 → 파일(또는 붙여넣기) → 미리보기 → 가져오기 */
export function CardImportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { update, toast } = useStore();
  const { setMonth } = useMonth();
  const cards = data.cards.filter((c) => c.active);
  const [cardId, setCardId] = useState<string>("");
  const [picked, setPicked] = useState(false);
  const [src, setSrc] = useState<Src | null>(null);
  const [mapping, setMapping] = useState<Mapping | undefined>();
  const [pv, setPv] = useState<CardPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"statement" | "date">("statement");
  const [month, setMonthSel] = useState<Month>("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSrc(null);
    setPv(null);
    setError(null);
    setMapping(undefined);
    setPicked(false);
    setCardId(cards[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const issuer = src ? issuerHint(src.name + " " + src.hint) : undefined;
  const missingCard = issuer && !cards.some((c) => c.issuer === issuer) ? issuer : null;

  const run = (s: Src, card: string, m?: Mapping) => {
    setError(null);
    try {
      const p = previewCard(data, s.bytes, s.name, card || undefined, m);
      setPv(p);
      if (p.status === "ok") setMonthSel(p.defaultMonth);
      if (p.status === "needs_mapping") setMapping(p.mapping);
    } catch (e) {
      setPv(null);
      setError((e as Error).message);
    }
  };

  const take = (s: Src) => {
    setSrc(s);
    setMapping(undefined);
    let card = cardId;
    if (!picked) {
      const iss = issuerHint(s.name + " " + s.hint);
      const hit = iss && cards.find((c) => c.issuer === iss);
      if (hit) {
        card = hit.id;
        setCardId(hit.id);
      }
    }
    run(s, card);
  };

  const onFile = async (f?: File | null) => {
    if (!f) return;
    take({ bytes: new Uint8Array(await f.arrayBuffer()), name: f.name, hint: "" });
  };

  const addCard = () => {
    if (!missingCard) return;
    const id = uid("c");
    update((d) => ({ ...d, cards: [...d.cards, { id, issuer: missingCard, name: missingCard, active: true }] }));
    setCardId(id);
    setPicked(true);
    toast(`${missingCard}를 추가했어요. 명세서 마감일은 설정 → 카드에서 정할 수 있어요`);
    // 새 카드는 아직 거래가 없으니 '이미 있음' 없이 다시 읽기
    if (src) setTimeout(() => run(src, id, mapping), 0);
  };

  const go = () => {
    if (!pv || pv.status !== "ok" || !src) return;
    if (!cardId) return setError("카드를 골라 주세요");
    setBusy(true);
    try {
      let out = { added: 0, learned: 0 };
      update((d) => {
        const r = applyCard(d, pv, { cardId, mode, month, remember, fileName: src.name });
        out = r;
        return r.data;
      });
      setTimeout(() => toast(`${out.added}건을 가져왔어요${out.learned ? ` · 가맹점 규칙 ${out.learned}개 기억` : ""}`), 0);
      if (mode === "statement") setMonth(month);
      onOpenChange(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const ok = pv?.status === "ok" ? pv : null;
  const chosen = ok ? ok.rows.filter((r) => r.include) : [];
  const setRow = (i: number, patch: Partial<{ include: boolean; cls: Cls; category?: string }>) => {
    if (!ok) return;
    setPv({ ...ok, rows: ok.rows.map((r) => (r.idx === i ? { ...r, ...patch } : r)) });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="카드 명세서 가져오기"
      description="카드사 홈페이지에서 받은 엑셀(.xlsx·.xls·.csv) 또는 보안메일에서 복사한 표"
      className="md:w-[760px]"
      footer={
        ok && (
          <div className="flex items-center gap-3">
            <span className="num min-w-0 flex-1 text-[14px] text-ink-3">{chosen.length}건 · {signedWon(chosen.reduce((a, r) => a + r.amount, 0))}</span>
            <Button size="lg" disabled={!chosen.length || busy} onClick={go}>{busy ? <Spinner className="h-5 w-5" /> : `${chosen.length}건 가져오기`}</Button>
          </div>
        )
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="어느 카드인가요?">
          <select value={cardId} onChange={(e) => { setCardId(e.target.value); setPicked(true); if (src) run(src, e.target.value, mapping); }}
            className="h-12 w-full rounded-[12px] bg-fill px-3 text-[16px] outline-none focus:ring-2 focus:ring-brand">
            {!cards.length && <option value="">등록된 카드 없음</option>}
            {cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}
          </select>
        </Field>
        <div
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void onFile(e.dataTransfer.files[0]); }}
          className={cn("flex min-h-[76px] cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-3 text-center text-[14px]", over ? "border-brand bg-brand-soft" : "border-line text-ink-3")}
        >
          <FileUp size={20} />
          <span className="mt-1 font-semibold text-ink-2">{src?.name ?? "파일 고르기 (끌어다 놓기)"}</span>
          <input ref={fileRef} type="file" hidden accept=".xlsx,.xls,.csv,.html,.htm" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
      </div>
      <Field label="또는 표를 복사해 붙여넣기" hint="보안메일·카드사 웹페이지: 내용이 보이게 연 뒤 전체 선택(Ctrl+A)·복사(Ctrl+C) → 여기를 누르고 붙여넣기" className="mt-3">
        <textarea
          rows={2}
          placeholder="여기를 누르고 붙여넣기 (Ctrl+V / 길게 눌러 붙여넣기)"
          className="w-full rounded-[12px] bg-fill px-4 py-3 text-[15px] outline-none focus:ring-2 focus:ring-brand"
          onPaste={(e) => {
            e.preventDefault();
            const html = e.clipboardData.getData("text/html");
            const txt = e.clipboardData.getData("text/plain");
            const enc = new TextEncoder();
            if (/<table/i.test(html)) take({ bytes: enc.encode(html), name: "붙여넣기.html", hint: txt.slice(0, 3000) });
            else if (txt.trim()) take({ bytes: enc.encode(txt), name: "붙여넣기.tsv", hint: txt.slice(0, 3000) });
            else toast("붙여넣을 내용이 없어요. 표를 먼저 복사해 주세요");
          }}
        />
      </Field>

      {missingCard && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[14px] bg-warn-soft px-4 py-3 text-[14px]">
          <span className="flex-1">{missingCard} 파일 같은데 등록된 {missingCard}가 없어요.</span>
          <Button size="sm" onClick={addCard}>{missingCard} 추가하고 고르기</Button>
        </div>
      )}
      {error && <p className="mt-3 rounded-[12px] bg-out-soft px-4 py-3 text-[14px] font-medium text-out">{error}</p>}

      {pv?.status === "needs_mapping" && (
        <div className="mt-4">
          <p className="mb-3 rounded-[12px] bg-warn-soft px-4 py-3 text-[14px]">처음 보는 모양이에요. 어느 칸이 무엇인지 골라 주세요. 한 번 고르면 다음부터 저절로 맞춰요.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(Object.keys(FIELD_LABELS) as F[]).map((f) => (
              <Field key={f} label={`${FIELD_LABELS[f]}${REQUIRED.includes(f) ? " *" : ""}`}>
                <select value={mapping?.[f] ?? ""} onChange={(e) => setMapping({ ...mapping, [f]: e.target.value === "" ? undefined : Number(e.target.value) })}
                  className="h-11 w-full rounded-[12px] bg-fill px-3 text-[15px]">
                  <option value="">없음</option>
                  {pv.headers.map((h, i) => <option key={i} value={i}>{h || `${i + 1}번째 칸`}</option>)}
                </select>
              </Field>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto rounded-[12px] border border-line">
            <table className="w-full text-[13px]">
              <thead><tr>{pv.headers.map((h, i) => <th key={i} className="border-b border-line px-2 py-1.5 text-left text-ink-3">{h}</th>)}</tr></thead>
              <tbody>{pv.sample.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-2 py-1.5 whitespace-nowrap">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <Button className="mt-3" block disabled={REQUIRED.some((f) => mapping?.[f] == null)} onClick={() => src && run(src, cardId, mapping)}>이 칸으로 읽기</Button>
        </div>
      )}

      {ok && (
        <div className="mt-4">
          <p className="text-[14px] text-ink-2">
            <b className="num">{ok.rows.length}건 · {won(ok.total)}</b>
            {ok.fileTotalMatch && <span className="ml-1 font-semibold text-ok">✓ 파일 합계와 같아요</span>}
            <span className="text-ink-3"> · {ok.range[0]} ~ {ok.range[1]}</span>
          </p>
          {ok.duplicates > 0 && <p className="mt-1 text-[13px] text-ink-3">이미 가계부에 있는 {ok.duplicates}건은 빼 두었어요 (체크하면 넣을 수 있어요).</p>}
          {ok.skippedInstallments > 0 && <p className="mt-1 text-[13px] text-ink-3">사용 기준이라 2회차 이후 할부 {ok.skippedInstallments}건은 넣지 않아요.</p>}
          <div className="mt-3 grid gap-2">
            <label className={cn("flex cursor-pointer flex-wrap items-center gap-2 rounded-[14px] border px-4 py-3 text-[15px]", mode === "statement" ? "border-brand bg-brand-soft" : "border-line")}>
              <input type="radio" checked={mode === "statement"} onChange={() => setMode("statement")} className="accent-brand" />
              <b>이 명세서를 한 달로</b>
              <TextInput type="month" value={month} onChange={(e) => setMonthSel(e.target.value)} className="h-10 w-auto px-3" />
              <span className="text-[13px] text-ink-3">가계부에 넣기 (예전 엑셀처럼)</span>
            </label>
            <label className={cn("flex cursor-pointer items-center gap-2 rounded-[14px] border px-4 py-3 text-[15px]", mode === "date" ? "border-brand bg-brand-soft" : "border-line")}>
              <input type="radio" checked={mode === "date"} onChange={() => setMode("date")} className="accent-brand" />
              <b>쓴 날짜로</b><span className="text-[13px] text-ink-3">카드 명세서 마감일로 달을 정해요</span>
            </label>
          </div>
          {mode === "statement" && data.closings[month] && <p className="mt-2 text-[13px] font-medium text-out">{monthLabel(month)}은 이미 확정했어요. 결산에서 확정을 푼 뒤 가져와 주세요.</p>}

          <ul className="mt-3 divide-y divide-line rounded-[14px] border border-line">
            {ok.rows.map((r) => (
              <li key={r.idx} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5", !r.include && "opacity-50")}>
                <input type="checkbox" checked={r.include} onChange={(e) => setRow(r.idx, { include: e.target.checked })} className="h-5 w-5 accent-brand" aria-label="넣기" />
                <div className="min-w-0 flex-1 basis-40">
                  <div className="truncate text-[15px] font-semibold">{r.merchant}</div>
                  <div className="text-[12px] text-ink-3">
                    {r.date.slice(5).replace("-", "/")}
                    {r.duplicate && <Badge className="ml-1 h-5 text-[11px]">이미 있음</Badge>}
                    {r.memo && ` · ${r.memo}`} · {r.by === "rule" ? "규칙" : r.by === "history" ? "지난 기록" : "추천"}
                  </div>
                </div>
                <div className="flex gap-1">
                  {(["house", "pocket"] as Cls[]).map((c) => (
                    <button key={c} onClick={() => setRow(r.idx, { cls: c })} className={cn("h-8 rounded-full px-3 text-[13px] font-semibold", r.cls === c ? "bg-brand text-white" : "bg-fill text-ink-3")}>
                      {c === "house" ? "가계" : "용돈"}
                    </button>
                  ))}
                </div>
                <select value={r.category ?? ""} onChange={(e) => setRow(r.idx, { category: e.target.value || undefined })} className="h-8 rounded-[10px] bg-fill px-2 text-[13px]">
                  <option value="">항목 없음</option>
                  {data.settings.categories.map((c) => <option key={c}>{c}</option>)}
                </select>
                <b className={cn("num w-24 text-right text-[15px]", r.amount < 0 && "text-in")}>{signedWon(r.amount).replace("+", "")}</b>
              </li>
            ))}
          </ul>
          <label className="mt-3 flex min-h-11 items-center gap-2 text-[14px] text-ink-2">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-5 w-5 accent-brand" />
            고른 분류·항목을 가맹점별로 기억하기 (다음부터 자동)
          </label>
        </div>
      )}
    </Sheet>
  );
}
