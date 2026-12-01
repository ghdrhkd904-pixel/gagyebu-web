import { useEffect, useState } from "react";

export type Route = "home" | "tx" | "month" | "fixed" | "settings";
const ROUTES: Route[] = ["home", "tx", "month", "fixed", "settings"];

function parse(): { route: Route; param?: string } {
  const [r, param] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/") as [Route, string?];
  return ROUTES.includes(r) ? { route: r, param: param ? decodeURIComponent(param) : undefined } : { route: "home" };
}

/** 해시 기반 이동 (#/tx, #/month) — GitHub Pages·파일 1개 버전에서도 뒤로가기 동작 */
export function useRoute() {
  const [state, setState] = useState(parse);
  useEffect(() => {
    const on = () => {
      const next = parse();
      setState((prev) => {
        if (prev.route !== next.route) window.scrollTo(0, 0);
        return next;
      });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return state;
}

export const go = (r: Route, param?: string) => (location.hash = r === "home" ? "/" : `/${r}${param ? `/${encodeURIComponent(param)}` : ""}`);
