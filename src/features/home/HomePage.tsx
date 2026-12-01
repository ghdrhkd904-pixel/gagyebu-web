import { AlertCircle, ArrowDownRight, ArrowUpRight, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MonthSwitch, PageHeader } from "../../components/layout/AppShell";
import { Badge, Card, CountUp, SectionTitle } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { categoryCompare, monthSummary, topMerchants, trend, type TrendPoint } from "../../domain/calc";
import { addMonth } from "../../domain/month";
import { cn, monthShort, num, won } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";
import { useMonth } from "../../store/month";
import { go } from "../../store/route";

/** 월급 한 줄이 어디로 갔는지: 고정비 | 용돈 | 가계 지출 | 남은 돈 */
export function Envelope({ income, fixed, allowance, house, balance }: { income: number; fixed: number; allowance: number; house: number; balance: number }) {
  const parts = [
    { name: "고정비", v: fixed, c: "#8b95a1" },
    { name: "용돈", v: allowance, c: "#b0b8c1" },
    { name: "가계 지출", v: house, c: "#4e5968" },
    { name: balance >= 0 ? "남은 돈" : "모자란 돈", v: Math.abs(balance), c: balance >= 0 ? "#3182f6" : "#f04452" },
  ];
  const base = Math.max(income, parts.reduce((a, p) => a + Math.max(0, p.v), 0), 1);
  return (
    <div>
      <div className="flex h-11 overflow-hidden rounded-[12px] bg-fill" role="img" aria-label="수입이 어디로 갔는지">
        {parts.map((p) => p.v > 0 && <span key={p.name} style={{ width: `${(p.v / base) * 100}%`, background: p.c }} className="h-full border-r-2 border-white last:border-r-0" title={`${p.name} ${won(p.v)}`} />)}
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[14px] sm:grid-cols-4">
        {parts.map((p) => (
          <li key={p.name} className="flex min-w-0 items-center gap-2">
            <i className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.c }} />
            <span className="whitespace-nowrap text-ink-3">{p.name}</span>
            <b className="num ml-auto whitespace-nowrap font-semibold text-ink-2">{num(p.v)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Delta({ now, prev, goodUp }: { now: number; prev: number; goodUp: boolean }) {
  const diff = now - prev;
  if (!diff) return <span className="text-ink-4">지난달과 같아요</span>;
  const up = diff > 0;
  return (
    <span className={cn("inline-flex items-center gap-0.5", up === goodUp ? "text-in" : "text-out")}>
      {up ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}
      지난달보다 {num(Math.abs(diff))}원
    </span>
  );
}

/** 최근 12개월: 수입(파랑)·지출(빨강) 선, 한 축. 누르거나 올리면 그 달 숫자 */
function TrendChart({ points }: { points: TrendPoint[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!points.some((p) => p.recorded)) return <p className="py-10 text-center text-[15px] text-ink-3">아직 쌓인 기록이 없어요.</p>;
  const H = w < 480 ? 180 : 220;
  const L = 44;
  const R = 12;
  const T = 14;
  const B = 26;
  const max = Math.max(...points.map((p) => Math.max(p.income, p.spending)), 1);
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const nice = Math.ceil(max / pow) * pow;
  const x = (i: number) => L + ((w - L - R) * i) / (points.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / nice);
  const short = (v: number) => (v >= 1e8 ? `${(v / 1e8).toFixed(1)}억` : v >= 1e4 ? `${Math.round(v / 1e4)}만` : String(v));
  const path = (k: "income" | "spending") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(" ");
  const pick = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    const i = Math.round(((clientX - r.left - L) / (w - L - R)) * (points.length - 1));
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const hp = hover != null ? points[hover] : null;
  return (
    <div ref={box} className="relative" onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)}>
      <svg width={w} height={H} className="block" role="img" aria-label="최근 12개월 수입과 지출">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={w - R} y1={y(nice * f)} y2={y(nice * f)} stroke="#e5e8eb" />
            <text x={L - 8} y={y(nice * f) + 4} textAnchor="end" fontSize="12" fill="#8b95a1">{short(nice * f)}</text>
          </g>
        ))}
        {points.map((p, i) => ((points.length - 1 - i) % (w < 480 ? 2 : 1) ? null : <text key={p.month} x={x(i)} y={H - 6} textAnchor="middle" fontSize="12" fill="#8b95a1">{monthShort(p.month)}</text>))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#d1d6db" />}
        <path d={path("income")} fill="none" stroke="#3182f6" strokeWidth={2.5} strokeLinejoin="round" />
        <path d={path("spending")} fill="none" stroke="#f04452" strokeWidth={2.5} strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={p.month}>
            <circle cx={x(i)} cy={y(p.income)} r={hover === i ? 5 : 3.5} fill="#3182f6" />
            <circle cx={x(i)} cy={y(p.spending)} r={hover === i ? 5 : 3.5} fill="#f04452" />
          </g>
        ))}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute top-1 rounded-[12px] bg-ink/90 px-3 py-2 text-[13px] text-white" style={{ left: Math.min(w - 170, Math.max(0, x(hover!) + 10)) }}>
          <b>{Number(hp.month.slice(5))}월</b>
          <div className="num">수입 {won(hp.income)}</div>
          <div className="num">지출 {won(hp.spending)}</div>
          <div className="num">남은 돈 {won(hp.balance)}</div>
        </div>
      )}
    </div>
  );
}

export function HomePage() {
  const data = useData();
  const { canEdit } = useStore();
  const { month, step } = useMonth();
  const s = monthSummary(data, month);
  const p = monthSummary(data, addMonth(month, -1));
  const cats = categoryCompare(data, month);
  const maxCat = Math.max(...cats.map((c) => c.amount), 1);
  const top = topMerchants(s.house, 8);
  const pct = s.allowance > 0 ? Math.min(100, (s.pocketUsed / s.allowance) * 100) : 0;
  const left = s.allowance - s.pocketUsed;

  return (
    <>
      <PageHeader title={`${data.settings.name === "나" ? "우리집" : data.settings.name} 가계부`} right={<MonthSwitch month={month} step={step} />} />

      {canEdit && !s.salary && (
        <button onClick={() => go("fixed")} className="mb-3 flex w-full items-center gap-2 rounded-[14px] bg-brand-soft px-4 py-3 text-left text-[15px] font-medium text-brand-strong">
          <AlertCircle size={18} /> {Number(month.slice(5))}월 월급을 아직 안 넣었어요 — 넣으러 가기
        </button>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card>
          <p className="text-[15px] font-medium text-ink-3">{Number(month.slice(5))}월 남은 돈 {s.closed && <Badge tone="brand" className="ml-1">확정</Badge>}</p>
          <CountUp value={s.balance} className={cn("mt-1 block text-[40px] font-extrabold leading-tight tracking-tight", s.balance < 0 ? "text-out" : "text-ink")} />
          <p className="mb-4 text-[14px]"><Delta now={s.balance} prev={p.balance} goodUp /></p>
          <Envelope income={s.income} fixed={s.fixedTotal} allowance={s.allowance} house={s.houseTotal} balance={s.balance} />
          <p className="mt-3 text-[13px] leading-relaxed text-ink-3">수입 {won(s.income)}에서 고정비·용돈·가계 지출을 뺀 돈이에요. 용돈으로 쓴 건 용돈 안에서 쓴 거라 따로 빼지 않아요.</p>
          {s.unclassified > 0 && <p className="mt-2 text-[13px] font-medium text-warn">분류 안 한 거래 {s.unclassified}건은 가계 지출로 계산했어요.</p>}
        </Card>

        <div className="grid grid-cols-2 gap-3">
          {[
            { l: "수입", v: s.income, pv: p.income, goodUp: true, c: "text-in" },
            { l: "고정비·용돈", v: s.fixedTotal + s.allowance, pv: p.fixedTotal + p.allowance, goodUp: false, c: "" },
            { l: "가계 지출", v: s.houseTotal, pv: p.houseTotal, goodUp: false, c: "" },
            { l: "용돈 남음", v: left, pv: p.allowance - p.pocketUsed, goodUp: true, c: left < 0 ? "text-out" : "" },
          ].map((k) => (
            <Card key={k.l} className="p-4">
              <p className="text-[14px] text-ink-3">{k.l}</p>
              <p className={cn("num mt-1 text-[20px] font-bold", k.c)}>{won(k.v)}</p>
              <p className="mt-1 text-[12px]"><Delta now={k.v} prev={k.pv} goodUp={k.goodUp} /></p>
            </Card>
          ))}
          <Card className="col-span-2 p-4">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-semibold text-ink-2">용돈 {won(s.allowance)}</span>
              <span className={cn("num font-bold", left < 0 ? "text-out" : "text-ink")}>{left < 0 ? `${won(-left)} 초과` : `${won(left)} 남음`}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-fill">
              <div className={cn("h-full rounded-full", left < 0 ? "bg-out" : "bg-brand")} style={{ width: `${left < 0 ? 100 : pct}%` }} />
            </div>
            <p className="mt-1.5 text-[13px] text-ink-3">용돈으로 {won(s.pocketUsed)} 썼어요 · {s.pocket.length}건</p>
          </Card>
        </div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card>
          <SectionTitle right={<span className="text-[13px] text-ink-3">지난달과 비교</span>}>어디에 많이 썼나</SectionTitle>
          {cats.length ? (
            <div className="flex flex-col gap-3.5">
              {cats.map((c) => (
                <div key={c.name}>
                  <div className="flex items-center justify-between gap-3 text-[15px]">
                    <span className="min-w-0 truncate font-medium">{c.name}{c.rising && <Badge tone="out" className="ml-1.5 h-6 text-[12px]">많이 늘었어요</Badge>}</span>
                    <b className="num shrink-0">{won(c.amount)}</b>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-fill">
                    <div className={cn("h-full rounded-full", c.rising ? "bg-out" : "bg-brand")} style={{ width: `${Math.max(1.5, (Math.max(0, c.amount) / maxCat) * 100)}%` }} />
                  </div>
                  <p className="mt-1 text-[12px] text-ink-3">{c.prev ? `지난달 ${won(c.prev)} → ${c.diff > 0 ? "+" : "−"}${won(Math.abs(c.diff))}` : "지난달 없음"}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-[15px] text-ink-3">
              이 달 가계 지출이 없어요.
              {canEdit && <Button size="md" variant="soft" className="mt-3" onClick={() => go("tx")}><Plus size={17} /> 쓴 돈 넣기</Button>}
            </div>
          )}
        </Card>
        <Card>
          <SectionTitle>많이 쓴 곳</SectionTitle>
          {top.length ? (
            <ol className="flex flex-col gap-3">
              {top.map((m, i) => (
                <li key={m.name} className="flex items-center gap-3">
                  <span className="num w-5 text-center text-[14px] font-bold text-ink-3">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3 text-[15px]"><span className="truncate">{m.name}</span><b className="num shrink-0">{won(m.amount)}</b></div>
                    <div className="mt-1 h-1.5 rounded-full bg-fill"><div className="h-full rounded-full bg-brand/70" style={{ width: `${(m.amount / top[0].amount) * 100}%` }} /></div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-8 text-center text-[15px] text-ink-3">내역이 없어요.</p>
          )}
        </Card>
      </div>

      <Card className="mt-3">
        <SectionTitle right={<span className="flex gap-3 text-[13px] text-ink-3"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-in" />수입</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-out" />지출</span></span>}>최근 12개월</SectionTitle>
        <TrendChart points={trend(data, month)} />
      </Card>
    </>
  );
}
