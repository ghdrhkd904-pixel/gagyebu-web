/**
 * 가족 링크로 보여줄 자료 — 비밀키·카드사 파일 칸 맞춤·출처 파일 이름은 뺀다.
 * (가계 자료 자체는 가족이 보라고 만든 것이라 그대로 둔다)
 */
import type { AppData } from "./types";

export function publicExport(input: AppData): AppData {
  const d: AppData = structuredClone(input);
  d.exportedAt = new Date().toISOString();
  delete d.settings.share;
  d.formats = {};
  for (const t of d.transactions) {
    delete t.source;
    delete t.key;
  }
  return d;
}
