import { createContext, useContext, useState, type ReactNode } from "react";
import { addMonth, thisMonth } from "../domain/month";
import type { Month } from "../domain/types";

/** 화면들이 같이 쓰는 '보고 있는 달' (새로고침해도 유지) */
const Ctx = createContext<{ month: Month; setMonth: (m: Month) => void; step: (n: number) => void } | null>(null);

function initial(): Month {
  try {
    const m = sessionStorage.getItem("gagyebu:month");
    if (m && /^\d{4}-\d{2}$/.test(m)) return m;
  } catch {
    /* 무시 */
  }
  return thisMonth();
}

export function MonthProvider({ children }: { children: ReactNode }) {
  const [month, set] = useState<Month>(initial);
  const setMonth = (m: Month) => {
    set(m);
    try {
      sessionStorage.setItem("gagyebu:month", m);
    } catch {
      /* 무시 */
    }
  };
  return <Ctx.Provider value={{ month, setMonth, step: (n) => setMonth(addMonth(month, n)) }}>{children}</Ctx.Provider>;
}

export function useMonth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("MonthProvider 안에서만");
  return c;
}
