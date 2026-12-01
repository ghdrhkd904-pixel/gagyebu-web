import { AlertTriangle, Check, CloudOff, Cloud, Copy, Link2, RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { Card, SectionTitle, Spinner } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Sheet } from "../../components/ui/sheet";
import { useData, useStore, type SyncStatus } from "../../store/AppStore";
import { memberLink } from "../../sync/cloud";
import { newShareKey } from "../../sync/crypto";
import { CloudSheet } from "./CloudSheet";

const hm = (iso: string) => new Date(iso).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

export function syncLabel(s: SyncStatus): { text: string; tone: "ok" | "busy" | "warn" | "bad" } {
  switch (s.state) {
    case "saved":
      return { text: `GitHub 에 저장됨 · ${hm(s.at)}`, tone: "ok" };
    case "saving":
      return { text: "GitHub 에 저장 중…", tone: "busy" };
    case "pending":
      return { text: "곧 저장해요…", tone: "busy" };
    case "offline":
      return { text: s.message, tone: "warn" };
    case "error":
      return { text: s.message, tone: "bad" };
    case "conflict":
      return { text: "다른 기기에서 먼저 고친 자료가 있어요", tone: "bad" };
    default:
      return { text: "연결 안 됨", tone: "warn" };
  }
}

/** GitHub 자동 저장 상태·연결 */
export function CloudCard() {
  const { cloud, sync, syncNow, disconnectCloud, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const label = syncLabel(sync);
  return (
    <Card className="mb-3">
      <SectionTitle>자동 저장 (GitHub)</SectionTitle>
      {cloud ? (
        <>
          <div
            className={
              "mb-3 flex items-center gap-2 rounded-[12px] px-3.5 py-3 text-[15px] font-medium " +
              (label.tone === "ok" ? "bg-ok-soft text-ok" : label.tone === "busy" ? "bg-brand-soft text-brand" : label.tone === "warn" ? "bg-warn-soft text-warn" : "bg-out-soft text-out")
            }
          >
            {label.tone === "ok" ? <Check size={18} /> : label.tone === "busy" ? <Spinner className="h-4 w-4" /> : <AlertTriangle size={18} />}
            <span className="min-w-0 flex-1">{label.text}</span>
          </div>
          <p className="mb-3 text-[14px] leading-relaxed text-ink-3">
            고치면 몇 초 뒤 <b className="font-semibold text-ink-2">{cloud.owner}/{cloud.dataRepo}</b> (비공개)에 자동 저장돼요. 다른 기기에서도 같은 열쇠로 연결하면 같은 자료를 써요.
          </p>
          <div className="flex gap-2">
            <Button variant="soft" size="md" className="flex-1" onClick={syncNow} disabled={sync.state === "saving"}>
              <RefreshCw size={17} /> 지금 저장
            </Button>
            <Button variant="secondary" size="md" className="flex-1" onClick={() => setConfirmOff(true)}>
              <CloudOff size={17} /> 연결 끊기
            </Button>
          </div>
          {(sync.state === "error" || sync.state === "offline") && (
            <Button variant="ghost" size="md" block className="mt-2" onClick={() => setOpen(true)}>
              열쇠 다시 넣기
            </Button>
          )}
        </>
      ) : (
        <>
          <p className="mb-3 text-[14px] leading-relaxed text-ink-3">
            지금은 자료가 이 기기 브라우저에만 있어요. GitHub 에 연결하면 PC·휴대폰 어디서나 같은 자료를 쓰고, 파일로 내보내고 불러올 필요가 없어요.
          </p>
          <Button size="lg" block onClick={() => setOpen(true)}>
            <Cloud size={19} /> GitHub 자동 저장 연결
          </Button>
        </>
      )}
      <CloudSheet open={open} onOpenChange={setOpen} />
      <Sheet
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title="GitHub 연결을 끊을까요?"
        description="이 기기에서 열쇠를 지워요. 자료는 이 기기와 GitHub 에 그대로 남아요."
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setConfirmOff(false)}>
              취소
            </Button>
            <Button
              variant="danger"
              size="lg"
              className="flex-1"
              onClick={() => {
                disconnectCloud();
                setConfirmOff(false);
                toast("연결을 끊었어요");
              }}
            >
              끊기
            </Button>
          </div>
        }
      >
        <span />
      </Sheet>
    </Card>
  );
}

/** 가족 링크 (한 번 보내 두면 가족은 항상 최신 가계부를 봄, 보기 전용) */
export function MemberLinkCard() {
  const data = useData();
  const { cloud, update, toast, sync } = useStore();
  const [confirmNew, setConfirmNew] = useState(false);
  const share = data.settings.share;
  const link = cloud && share ? memberLink(cloud.owner, cloud.appRepo, share.key) : null;

  const makeKey = () => update((d) => ({ ...d, settings: { ...d.settings, share: { key: newShareKey(), createdAt: new Date().toISOString() } } }));

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast("링크를 복사했어요. 카톡에 붙여넣으세요");
    } catch {
      window.prompt("이 링크를 복사하세요", link);
    }
  };
  const send = async () => {
    if (!link) return;
    try {
      await navigator.share({ title: "우리집 가계부", text: "우리집 가계부 보기", url: link });
    } catch {
      /* 취소 */
    }
  };

  return (
    <Card className="mb-3">
      <SectionTitle>가족 링크 (아내에게 보내기)</SectionTitle>
      {!cloud ? (
        <p className="text-[14px] leading-relaxed text-ink-3">위의 GitHub 자동 저장을 먼저 연결하면, 누르기만 하면 항상 최신 가계부를 보는 링크를 만들 수 있어요.</p>
      ) : !share ? (
        <>
          <p className="mb-3 text-[14px] leading-relaxed text-ink-3">
            카톡으로 한 번만 보내 두면, 아내분은 링크를 눌러 항상 최신 가계부(남은 돈·결산·쓴 돈)를 볼 수 있어요(보기 전용). 자료는 암호화돼서 올라가고 비밀키는 링크의 # 뒤에만 있어서, 링크를 모르는 사람은 볼 수 없어요.
          </p>
          <Button size="lg" block onClick={() => makeKey()}>
            <Link2 size={19} /> 가족 링크 만들기
          </Button>
        </>
      ) : (
        <>
          <div className="mb-3 break-all rounded-[12px] bg-fill px-3.5 py-3 font-mono text-[13px] leading-relaxed text-ink-2">{link}</div>
          {sync.state !== "saved" && sync.state !== "off" && (
            <p className="mb-3 text-[13px] text-ink-3">저장이 끝나면 가족 화면에 반영돼요 ({syncLabel(sync).text})</p>
          )}
          <div className="flex gap-2">
            <Button size="lg" className="flex-1" onClick={copy}>
              <Copy size={18} /> 링크 복사
            </Button>
            {typeof navigator.share === "function" && (
              <Button size="lg" variant="soft" className="flex-1" onClick={send}>
                <Send size={18} /> 보내기
              </Button>
            )}
          </div>
          <button onClick={() => setConfirmNew(true)} className="mt-1 flex min-h-11 items-center text-[14px] font-semibold text-ink-3 underline underline-offset-2">
            링크 바꾸기 (링크가 밖으로 샜을 때)
          </button>
          <Sheet
            open={confirmNew}
            onOpenChange={setConfirmNew}
            title="새 링크를 만들까요?"
            description="지금 링크는 더 이상 열리지 않아요. 새 링크를 다시 보내야 해요."
            footer={
              <div className="flex gap-2">
                <Button variant="secondary" size="lg" className="flex-1" onClick={() => setConfirmNew(false)}>
                  취소
                </Button>
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => {
                    makeKey();
                    setConfirmNew(false);
                    toast("새 링크를 만들었어요");
                  }}
                >
                  새 링크 만들기
                </Button>
              </div>
            }
          >
            <span />
          </Sheet>
        </>
      )}
    </Card>
  );
}

