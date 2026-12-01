/**
 * 가계부 자료 (JSON 파일 하나 = GitHub 비공개 저장소의 gagyebu_data.json)
 *
 * 계산 규칙 (예전 엑셀과 같음)
 *   남은 돈 = 월급·기타 수입 − 고정비 − 이번 달 용돈 − 가계 지출
 *   용돈(pocket)으로 분류한 거래는 용돈 금액 안에서 쓴 것이라 남은 돈에서 또 빼지 않는다.
 *   분류 안 한 거래(cls 없음)는 가계 지출로 계산한다.
 *
 * 금액은 원 단위 정수, 달은 'YYYY-MM', 날짜는 'YYYY-MM-DD'.
 */

export type Month = string;
export type Cls = "house" | "pocket";
export type Method = "card" | "cash" | "transfer";

export interface Income {
  id: string;
  month: Month;
  kind: "salary" | "bonus" | "other";
  amount: number;
  memo?: string;
}

export interface FixedCost {
  id: string;
  name: string;
  category?: string;
  startMonth: Month;
  /** 이 달까지 (없으면 계속) */
  endMonth?: Month;
  /** 금액 이력: 그 달부터 이 금액 */
  history: { from: Month; amount: number }[];
  memo?: string;
}

export interface Card {
  id: string;
  issuer: string;
  name: string;
  /** 명세서 마감일: 이 날까지 쓴 건 그 달, 다음 날부터는 다음 달 가계부 (없으면 쓴 달 그대로) */
  cutoff?: number;
  active: boolean;
  memo?: string;
}

export interface Tx {
  id: string;
  date: string;
  /** 이 거래가 들어가는 가계부 달 (명세서 기준) */
  month: Month;
  merchant: string;
  /** 지출은 양수, 취소·환불은 음수 */
  amount: number;
  method: Method;
  cardId?: string;
  cls?: Cls;
  category?: string;
  memo?: string;
  installment?: number;
  round?: number;
  approval?: string;
  /** 어디서 왔는지 (파일 이름 등) */
  source?: string;
  /** 같은 거래를 두 번 넣지 않기 위한 열쇠 */
  key?: string;
}

export interface Rule {
  /** 가맹점 이름(공백 빼고 소문자)에 이 글자가 들어 있으면 적용 — 긴 것이 먼저 */
  pattern: string;
  cls?: Cls;
  category?: string;
}

export interface Settings {
  name: string;
  categories: string[];
  installmentBasis: "billing" | "usage";
  /** 가족 링크(암호화 공유) 비밀키 */
  share?: { key: string; createdAt: string };
}

export interface AppData {
  app: "gagyebu";
  schemaVersion: 1;
  exportedAt?: string;
  settings: Settings;
  incomes: Income[];
  fixedCosts: FixedCost[];
  /** 용돈 이력: 그 달부터 이 금액 */
  allowances: { from: Month; amount: number }[];
  cards: Card[];
  transactions: Tx[];
  rules: Rule[];
  /** 카드사 파일 모양별 칸 맞춤 (제목 줄 → 칸 번호) */
  formats: Record<string, Record<string, number>>;
  /** 결산 확정한 달 (확정 당시 남은 돈) */
  closings: Record<Month, { at: string; balance: number }>;
}

export const DEFAULT_CATEGORIES = [
  "식비", "외식", "카페·간식", "교통", "주거·관리비", "통신", "보험", "의료",
  "육아", "교육", "쇼핑", "생활용품", "경조사", "여가·여행", "구독", "저축·투자", "기타",
];

export function emptyData(name = "나"): AppData {
  return {
    app: "gagyebu",
    schemaVersion: 1,
    settings: { name, categories: [...DEFAULT_CATEGORIES], installmentBasis: "billing" },
    incomes: [],
    fixedCosts: [],
    allowances: [],
    cards: [],
    transactions: [],
    rules: [],
    formats: {},
    closings: {},
  };
}

let seq = 0;
/** 짧은 고유 id */
export const uid = (p = "") => `${p}${Date.now().toString(36)}${(seq++ % 1296).toString(36).padStart(2, "0")}${Math.random().toString(36).slice(2, 6)}`;
