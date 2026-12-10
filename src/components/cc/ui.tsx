import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const stateTone: Record<string, string> = {
  ONLINE: "text-ok", IDLE: "text-info", RUNNING: "text-info", DEGRADED: "text-warn", BLOCKED: "text-crit",
  "NOT CONFIGURED": "text-idle", "NEVER EXECUTED": "text-idle", FAILED: "text-crit",
  OK: "text-ok", DOWN: "text-crit", NORMAL: "text-ok", ELEVATED: "text-warn", CRITICAL: "text-crit", CONTAINMENT: "text-crit",
  LIVE: "text-ok", STALE: "text-warn", "NO DATA": "text-idle", READY: "text-ok", "NOT READY": "text-warn", UNKNOWN: "text-idle",
  VERIFIED_REMOTE: "text-ok", VERIFIED_LOCAL_ONLY: "text-warn", UNVERIFIED: "text-idle",
  critical: "text-crit", high: "text-crit", medium: "text-warn", low: "text-info", info: "text-idle",
};
export const tone = (s: string | null | undefined) => (s && stateTone[s]) || "text-muted-foreground";

export function Dot({ state }: { state: string }) {
  return <span aria-hidden className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current", tone(state))} />;
}
export function Status({ state, className }: { state: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider", tone(state), className)}>
      <Dot state={state} />{state.toUpperCase()}
    </span>
  );
}
export function Panel({ code, title, right, children, className }: { code?: string; title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("panel flex min-w-0 flex-col", className)} aria-label={title}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <h2 className="min-w-0 truncate font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground">
          {code && <span className="mr-2 text-info">{code}</span>}{title}
        </h2>
        {right}
      </header>
      <div className="min-h-0 flex-1 p-3">{children}</div>
    </section>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-20 items-center justify-center border border-dashed border-border p-4 text-center font-mono text-[11px] text-muted-foreground">{children}</div>;
}
export function ts(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toISOString().replace("T", " ").slice(0, 19) + "Z";
}
export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
export function bytes(n: number | null | undefined) {
  if (n == null) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1)} ${u[i]}`;
}
