import { Cloud, FileSpreadsheet, FolderOpen, Sparkles, WalletCards } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/button";
import { emptyData } from "../../domain/types";
import { useStore } from "../../store/AppStore";
import { validateData } from "../../store/storage";
import { CloudSheet } from "../settings/CloudSheet";
import { LegacySheet } from "../settings/LegacySheet";

/** 처음 연 화면 (자료가 없을 때) */
export function Welcome() {
  const { replace, toast, loadError } = useStore();
  const [cloud, setCloud] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-center px-6 py-10">
      <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-[18px] bg-brand text-white"><WalletCards size={30} /></span>
      <h1 className="text-[30px] font-extrabold leading-tight">우리집 가계부</h1>
      <p className="mt-2 text-[16px] leading-relaxed text-ink-3">월급에서 고정비·용돈·가계 지출을 빼고 이번 달 남은 돈을 보여 줘요. PC·휴대폰 어디서나 같은 자료를 써요.</p>
      {loadError && <p className="mt-4 rounded-[14px] bg-out-soft px-4 py-3 text-[15px] text-out">{loadError}</p>}
      <div className="mt-8 grid gap-2.5">
        <Button size="xl" block onClick={() => setCloud(true)}><Cloud size={20} /> GitHub 에서 불러오기</Button>
        <Button size="xl" variant="soft" block onClick={() => setLegacy(true)}><FileSpreadsheet size={20} /> 예전 엑셀 가계부로 시작</Button>
        <Button size="xl" variant="secondary" block onClick={() => { replace(emptyData()); toast("새 가계부를 만들었어요. '매달'에서 월급·고정비부터 넣어 보세요"); }}><Sparkles size={20} /> 새로 시작</Button>
        <Button size="lg" variant="ghost" block onClick={() => file.current?.click()}><FolderOpen size={19} /> 백업 파일 열기 (.json)</Button>
        <input ref={file} type="file" hidden accept=".json" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const x = JSON.parse(await f.text());
            validateData(x);
            replace(x);
          } catch (err) {
            toast((err as Error).message);
          }
        }} />
      </div>
      <p className="mt-6 text-[13px] leading-relaxed text-ink-4">GitHub 에 연결하기 전까지 자료는 이 기기 브라우저에만 저장돼요. 아내분은 가족 링크로 열면 돼요.</p>
      <CloudSheet open={cloud} onOpenChange={setCloud} />
      <LegacySheet open={legacy} onOpenChange={setLegacy} />
    </div>
  );
}
