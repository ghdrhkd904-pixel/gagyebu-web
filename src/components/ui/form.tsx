import type { InputHTMLAttributes, ReactNode } from "react";
import { cn, num } from "../../lib/format";

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[13px] text-ink-3">{hint}</span>}
    </label>
  );
}

export function TextInput({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("h-12 w-full rounded-[12px] bg-fill px-4 text-[16px] outline-none placeholder:text-ink-4 focus:ring-2 focus:ring-brand", className)} {...p} />;
}

/** 숫자 입력 (쉼표 자동, 단위 표시) */
export function NumberInput({
  value,
  onChange,
  unit = "원",
  className,
  big,
  placeholder = "0",
  autoFocus,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  unit?: string;
  className?: string;
  big?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cn("flex items-center rounded-[12px] bg-fill px-4 focus-within:ring-2 focus-within:ring-brand", big ? "h-16" : "h-12", className)}>
      <input
        inputMode="numeric"
        autoFocus={autoFocus}
        value={value == null ? "" : num(value)}
        placeholder={placeholder}
        onChange={(e) => {
          const d = e.target.value.replace(/[^\d]/g, "");
          onChange(d ? Number(d) : null);
        }}
        className={cn("num w-full min-w-0 bg-transparent outline-none placeholder:text-ink-4", big ? "text-[28px] font-bold" : "text-[16px]")}
      />
      <span className={cn("shrink-0 whitespace-nowrap pl-1 text-ink-3", big && "text-[20px] font-semibold")}>{unit}</span>
    </div>
  );
}

export function Chip({ on, children, onClick, className }: { on: boolean; children: ReactNode; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold transition-colors",
        on ? "bg-ink text-white" : "bg-fill text-ink-2 hover:bg-fill-2",
        className,
      )}
    >
      {children}
    </button>
  );
}

