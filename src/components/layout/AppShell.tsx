import { CalendarClock, ChevronLeft, ChevronRight, Eye, House, ReceiptText, Settings, WalletCards } from "lucide-react";
import type { ReactNode } from "react";
import { cn, date } from "../../lib/format";
import { go, type Route } from "../../store/route";
import { useStore } from "../../store/AppStore";
import { Button } from "../ui/button";

const TABS: { route: Route; label: string; icon: typeof House }[] = [
  { route: "home", label: "홈", icon: House },
  { route: "tx", label: "쓴 돈", icon: ReceiptText },
  { route: "month", label: "결산", icon: WalletCards },
  { route: "fixed", label: "매달", icon: CalendarClock },
  { route: "settings", label: "설정", icon: Settings },
];

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { data, toastMsg, saveError, canEdit, sync, resolveConflict } = useStore();
  const active = route;
  return (
    <div className="min-h-dvh md:flex">
      {/* PC: 왼쪽 사이드바 */}
      <aside className="hidden w-[248px] shrink-0 bg-card md:block">
       <div className="sticky top-0 flex h-dvh flex-col px-4 py-6">
        <div className="mb-8 flex items-center gap-2.5 px-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-brand text-white"><WalletCards size={20} /></span>
          <span className="text-[18px] font-bold">우리집 가계부</span>
        </div>
        <nav className="flex flex-col gap-1">
          {TABS.map((t) => (
            <button
              key={t.route}
              onClick={() => go(t.route)}
              aria-current={active === t.route ? "page" : undefined}
              className={cn(
                "flex h-12 items-center gap-3 rounded-[12px] px-3 text-[16px] font-semibold transition-colors",
                active === t.route ? "bg-fill text-ink" : "text-ink-3 hover:bg-fill/60",
              )}
            >
              <t.icon size={22} strokeWidth={active === t.route ? 2.4 : 2} />
              {t.label}
            </button>
          ))}
        </nav>
       </div>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-[640px] px-4 lg:max-w-[980px] pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:px-8 md:pt-10 md:pb-16">
        {!canEdit && data && (
          <div className="mb-3 flex items-center gap-2 rounded-[14px] bg-brand-soft px-4 py-3 text-[14px] font-medium text-brand-strong">
            <Eye size={17} className="shrink-0" />
            <span>
              {data.exportedAt ? `${date(data.exportedAt)} 기준 자료` : "공유받은 자료"} · 보기 전용
            </span>
          </div>
        )}
        {sync.state === "conflict" && (
          <div className="mb-3 rounded-[14px] bg-warn-soft px-4 py-3 text-[14px] font-medium text-ink-2">
            <p className="mb-2">다른 기기에서 먼저 고친 자료가 GitHub 에 있어요. 어느 쪽을 쓸까요?</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => void resolveConflict("remote")}>GitHub 자료 받기</Button>
              <Button size="sm" variant="secondary" onClick={() => void resolveConflict("local")}>이 기기 자료로 덮어쓰기</Button>
            </div>
          </div>
        )}
        {sync.state === "error" && (
          <button onClick={() => go("settings")} className="mb-3 block w-full rounded-[14px] bg-out-soft px-4 py-3 text-left text-[14px] font-medium text-out">
            {sync.message}
          </button>
        )}
        {saveError && (
          <div className="mb-3 rounded-[14px] bg-out-soft px-4 py-3 text-[14px] font-medium text-out">{saveError}</div>
        )}
        {children}
      </main>

      {/* 모바일: 하단 탭바 */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-white/95 backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-[640px]">
          {TABS.map((t) => {
            const on = active === t.route;
            return (
              <button
                key={t.route}
                onClick={() => go(t.route)}
                aria-current={on ? "page" : undefined}
                className={cn("flex h-[62px] flex-1 flex-col items-center justify-center gap-1 text-[13px] font-semibold", on ? "text-ink" : "text-ink-4")}
              >
                <t.icon size={24} strokeWidth={on ? 2.4 : 2} />
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>

      {toastMsg && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(80px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-[400px] rounded-[14px] bg-ink/90 px-5 py-3.5 text-center text-[15px] font-medium text-white md:bottom-8"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

/** 보고 있는 달 바꾸기 ‹ 2026년 10월 › */
export function MonthSwitch({ month, step }: { month: string; step: (n: number) => void }) {
  return (
    <div className="flex h-11 items-center rounded-full bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <button aria-label="이전 달" onClick={() => step(-1)} className="flex h-11 w-11 items-center justify-center text-ink-3 hover:text-ink">
        <ChevronLeft size={20} />
      </button>
      <span className="num min-w-[104px] text-center text-[16px] font-bold">{month.slice(0, 4)}년 {Number(month.slice(5))}월</span>
      <button aria-label="다음 달" onClick={() => step(1)} className="flex h-11 w-11 items-center justify-center text-ink-3 hover:text-ink">
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3 pt-2">
      <div>
        <h1 className="text-[26px] font-bold leading-tight text-ink">{title}</h1>
        {sub && <p className="mt-1 text-[15px] text-ink-3">{sub}</p>}
      </div>
      {right}
    </header>
  );
}
