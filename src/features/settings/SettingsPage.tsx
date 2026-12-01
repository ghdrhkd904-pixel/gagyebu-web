import { Download, FileUp, Plus, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { PageHeader } from "../../components/layout/AppShell";
import { Card, Row, Segmented, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Field, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { cardLabel } from "../../domain/calc";
import { norm } from "../../domain/categorize";
import { uid, type Card as CardT, type Cls, type Rule } from "../../domain/types";
import { cn } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { downloadFile, validateData } from "../../store/storage";
import { LegacySheet } from "./LegacySheet";
import { CloudCard, MemberLinkCard } from "./ShareCard";

const ISSUERS = ["삼성카드", "하나카드", "MG새마을금고", "신한카드", "KB국민카드", "현대카드", "롯데카드", "우리카드", "NH농협카드", "BC카드"];

function CardSheet({ open, onOpenChange, card }: { open: boolean; onOpenChange: (o: boolean) => void; card: CardT | null }) {
  const { update, toast } = useStore();
  const [issuer, setIssuer] = useState(card?.issuer ?? "");
  const [name, setName] = useState(card?.name ?? "");
  const [cutoff, setCutoff] = useState(card?.cutoff ? String(card.cutoff) : "");
  const [active, setActive] = useState(card?.active ?? true);
  const key = `${open}${card?.id}`;
  const [k, setK] = useState(key);
  if (k !== key) {
    setK(key);
    setIssuer(card?.issuer ?? "");
    setName(card?.name ?? "");
    setCutoff(card?.cutoff ? String(card.cutoff) : "");
    setActive(card?.active ?? true);
  }
  const save = () => {
    if (!issuer.trim()) return toast("카드사를 넣어 주세요");
    const c = Number(cutoff);
    const next: CardT = { id: card?.id ?? uid("c"), issuer: issuer.trim(), name: name.trim() || issuer.trim(), active, cutoff: c >= 1 && c <= 31 ? c : undefined, memo: card?.memo };
    update((d) => ({ ...d, cards: card ? d.cards.map((x) => (x.id === card.id ? next : x)) : [...d.cards, next] }));
    onOpenChange(false);
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={card ? "카드 고치기" : "카드 추가"} footer={<Button size="lg" block onClick={save}>저장</Button>}>
      <div className="grid gap-4">
        <Field label="카드사">
          <TextInput list="issuers" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="목록에서 고르거나 직접 입력" />
          <datalist id="issuers">{ISSUERS.map((i) => <option key={i} value={i} />)}</datalist>
        </Field>
        <Field label="카드 이름" hint="같은 카드사 카드가 여러 장이면 구분해 주세요"><TextInput value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="명세서 마감일" hint="예: 22 → 23일부터 쓴 건 다음 달 가계부(직접 넣을 때·'쓴 날짜로' 가져올 때). 비워 두면 쓴 달 그대로.">
          <TextInput inputMode="numeric" value={cutoff} onChange={(e) => setCutoff(e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder="비워 두면 말일" />
        </Field>
        <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-brand" /> 지금 쓰는 카드</label>
      </div>
    </Sheet>
  );
}

function RulesCard() {
  const d = useData();
  const { update } = useStore();
  const [pattern, setPattern] = useState("");
  const rules = [...d.rules].sort((a, b) => a.pattern.localeCompare(b.pattern));
  const set = (r: Rule, patch: Partial<Rule>) => update((x) => ({ ...x, rules: x.rules.map((y) => (y.pattern === r.pattern ? { ...y, ...patch, pattern: patch.pattern != null ? norm(patch.pattern) : y.pattern } : y)) }));
  return (
    <Card className="mb-3">
      <SectionTitle>가맹점 자동 분류 <span className="text-[14px] font-normal text-ink-3">{rules.length}개</span></SectionTitle>
      <p className="mb-3 text-[14px] leading-relaxed text-ink-3">가맹점 이름에 이 글자가 있으면 가계/용돈과 항목을 자동으로 맞춰요. 분류를 바꿀 때마다 저절로 쌓여요. 글자를 줄이면(예: 씨유) 모든 지점에 적용돼요.</p>
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (norm(pattern)) update((x) => ({ ...x, rules: [...x.rules.filter((r) => r.pattern !== norm(pattern)), { pattern: norm(pattern), cls: "house" }] })); setPattern(""); }}>
        <TextInput value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="가맹점 글자 (예: 씨유, 주유소)" />
        <Button size="lg" variant="soft" type="submit"><Plus size={18} /></Button>
      </form>
      <details open={rules.length <= 10}>
        <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-semibold text-ink-3">규칙 보기</summary>
        <ul className="divide-y divide-line">
          {rules.map((r) => (
            <li key={r.pattern} className="flex flex-wrap items-center gap-2 py-2">
              <input defaultValue={r.pattern} onBlur={(e) => e.target.value.trim() && e.target.value !== r.pattern && set(r, { pattern: e.target.value })} className="h-9 min-w-0 flex-1 basis-32 rounded-[10px] bg-fill px-3 text-[14px]" />
              <div className="flex gap-1">
                {(["house", "pocket"] as Cls[]).map((c) => <button key={c} onClick={() => set(r, { cls: c })} className={cn("h-8 rounded-full px-3 text-[13px] font-semibold", r.cls === c ? "bg-brand text-white" : "bg-fill text-ink-3")}>{c === "house" ? "가계" : "용돈"}</button>)}
              </div>
              <select value={r.category ?? ""} onChange={(e) => set(r, { category: e.target.value || undefined })} className="h-9 rounded-[10px] bg-fill px-2 text-[13px]">
                <option value="">항목 없음</option>
                {d.settings.categories.map((c) => <option key={c}>{c}</option>)}
              </select>
              <Button size="sm" variant="ghost" onClick={() => update((x) => ({ ...x, rules: x.rules.filter((y) => y.pattern !== r.pattern) }))}>지우기</Button>
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

export function SettingsPage() {
  const d = useData();
  const { canEdit, update, replace, toast, source } = useStore();
  const [cardEdit, setCardEdit] = useState<CardT | null>(null);
  const [cardNew, setCardNew] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [newCat, setNewCat] = useState("");
  const backup = useRef<HTMLInputElement>(null);

  if (!canEdit)
    return (
      <>
        <PageHeader title="설정" />
        <Card><p className="text-[15px] leading-relaxed text-ink-2">가족 링크로 연 가계부라 보기만 할 수 있어요. 고친 내용은 자동으로 이 화면에 반영돼요.</p></Card>
      </>
    );

  return (
    <>
      <PageHeader title="설정" />
      <CloudCard />
      <MemberLinkCard />

      <Card className="mb-3">
        <SectionTitle right={<Button size="sm" variant="soft" onClick={() => setCardNew(true)}><Plus size={16} /> 추가</Button>}>카드</SectionTitle>
        {d.cards.map((c) => (
          <Row key={c.id} onClick={() => setCardEdit(c)} title={<span className={c.active ? "" : "text-ink-4"}>{cardLabel(c)}</span>}
            sub={`${c.cutoff ? `매월 ${c.cutoff}일 마감` : "쓴 달 기준"}${c.active ? "" : " · 안 씀"}`} />
        ))}
        {!d.cards.length && <p className="py-4 text-center text-[15px] text-ink-3">등록된 카드가 없어요.</p>}
      </Card>

      <RulesCard />

      <Card className="mb-3">
        <SectionTitle>항목</SectionTitle>
        <div className="flex flex-wrap gap-1.5">
          {d.settings.categories.map((c) => (
            <span key={c} className="inline-flex h-9 items-center gap-1 rounded-full bg-fill pr-1 pl-3 text-[14px] font-semibold text-ink-2">
              {c}
              <button aria-label={`${c} 지우기`} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-4 hover:bg-fill-2"
                onClick={() => update((x) => ({ ...x, settings: { ...x.settings, categories: x.settings.categories.filter((y) => y !== c) } }))}>×</button>
            </span>
          ))}
        </div>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); const n = newCat.trim(); if (n && !d.settings.categories.includes(n)) update((x) => ({ ...x, settings: { ...x.settings, categories: [...x.settings.categories, n] } })); setNewCat(""); }}>
          <TextInput value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="새 항목" maxLength={20} />
          <Button size="lg" variant="soft" type="submit">추가</Button>
        </form>
        <p className="mt-2 text-[13px] text-ink-3">항목을 지워도 지난 기록의 항목 이름은 그대로 남아요.</p>
      </Card>

      <Card className="mb-3">
        <SectionTitle>할부 계산</SectionTitle>
        <Segmented value={d.settings.installmentBasis} onChange={(v) => update((x) => ({ ...x, settings: { ...x.settings, installmentBasis: v } }))}
          options={[{ value: "billing", label: "매달 청구액" }, { value: "usage", label: "산 달에 전부" }]} />
      </Card>

      <Card className="mb-3">
        <SectionTitle>자료</SectionTitle>
        <div className="grid gap-2">
          <Button variant="secondary" size="lg" block onClick={() => setLegacy(true)}><FileUp size={18} /> 예전 엑셀 가계부 가져오기</Button>
          <Button variant="secondary" size="lg" block onClick={() => downloadFile(`가계부_백업_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...d, exportedAt: new Date().toISOString() }, null, 1))}><Download size={18} /> 백업 파일로 저장 (.json)</Button>
          <Button variant="ghost" size="lg" block onClick={() => backup.current?.click()}><Upload size={18} /> 백업 파일 열기</Button>
          <input ref={backup} type="file" hidden accept=".json" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const x = JSON.parse(await f.text());
              validateData(x);
              if (!confirm("지금 자료를 이 백업 파일로 바꿀까요?")) return;
              replace(x);
              toast("백업 파일을 열었어요");
            } catch (err) {
              toast((err as Error).message);
            }
          }} />
        </div>
        <p className="mt-2 text-[13px] text-ink-3">{source === "cloud" ? "GitHub 에 자동 저장되고, 저장할 때마다 이전 버전이 GitHub 기록에 남아요." : "지금은 이 기기 브라우저에만 저장돼요. GitHub 자동 저장을 연결하거나 가끔 백업 파일로 저장해 주세요."}</p>
      </Card>

      <Card className="mb-3">
        <SectionTitle>이름</SectionTitle>
        <TextInput defaultValue={d.settings.name} onBlur={(e) => e.target.value.trim() && update((x) => ({ ...x, settings: { ...x.settings, name: e.target.value.trim() } }))} maxLength={20} />
      </Card>

      <CardSheet open={cardNew || !!cardEdit} onOpenChange={(o) => { if (!o) { setCardNew(false); setCardEdit(null); } }} card={cardEdit} />
      <LegacySheet open={legacy} onOpenChange={setLegacy} />
    </>
  );
}
