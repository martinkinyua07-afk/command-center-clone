import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2, Minus, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

export interface Win { id: string; module: string; title: string; x: number; y: number; w: number; h: number; z: number; min: boolean; max: boolean; arg?: string }
interface Ctx {
  wins: Win[]; tabbed: boolean; active: string | null;
  open: (module: string, title: string, arg?: string) => void;
  close: (id: string) => void; focus: (id: string) => void; patch: (id: string, p: Partial<Win>) => void;
  setTabbed: (t: boolean) => void; reset: () => void;
}
const WinCtx = createContext<Ctx | null>(null);
export const useWindows = () => {
  const c = useContext(WinCtx);
  if (!c) throw new Error("WindowProvider missing");
  return c;
};
const KEY = "pdf.workspace.v1";

export function WindowProvider({ children }: { children: ReactNode }) {
  const [wins, setWins] = useState<Win[]>([]);
  const [tabbed, setTabbed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw) as { wins: Win[]; tabbed: boolean }; setWins(s.wins ?? []); setTabbed(!!s.tabbed); }
    } catch { /* ignore corrupt layout */ }
    loaded.current = true;
  }, []);
  useEffect(() => { if (loaded.current) localStorage.setItem(KEY, JSON.stringify({ wins, tabbed })); }, [wins, tabbed]);

  const topZ = () => wins.reduce((m, w) => Math.max(m, w.z), 10) + 1;
  const open = useCallback((module: string, title: string, arg?: string) => {
    setWins((ws) => {
      const id = arg ? `${module}:${arg}` : module;
      const z = ws.reduce((m, w) => Math.max(m, w.z), 10) + 1;
      const ex = ws.find((w) => w.id === id);
      if (ex) return ws.map((w) => (w.id === id ? { ...w, z, min: false } : w));
      const n = ws.length;
      const win: Win = { id, module, title, x: 120 + (n % 6) * 32, y: 90 + (n % 6) * 28, w: 760, h: 480, z, min: false, max: false };
      if (arg) win.arg = arg;
      return [...ws, win];
    });
    setActive(arg ? `${module}:${arg}` : module);
  }, []);
  const close = (id: string) => setWins((ws) => ws.filter((w) => w.id !== id));
  const focus = (id: string) => { setActive(id); setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z: topZ(), min: false } : w))); };
  const patch = (id: string, p: Partial<Win>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const reset = () => { setWins([]); setTabbed(false); localStorage.removeItem(KEY); };
  return <WinCtx.Provider value={{ wins, tabbed, active, open, close, focus, patch, setTabbed, reset }}>{children}</WinCtx.Provider>;
}

export function WindowLayer({ render }: { render: (w: Win) => ReactNode }) {
  const { wins, tabbed, active, focus, close, patch } = useWindows();
  const mobile = useIsMobile();
  if (wins.length === 0) return null;

  if (tabbed || mobile) {
    const visible = wins.filter((w) => !w.min);
    const cur = visible.find((w) => w.id === active) ?? visible[visible.length - 1];
    return (
      <>
        <Taskbar />
        {cur && (
          <div role="dialog" aria-label={cur.title} className="panel fixed inset-x-0 bottom-9 top-12 z-[60] flex flex-col md:inset-x-6 md:top-16">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-border bg-sidebar px-1">
              {visible.map((w) => (
                <button key={w.id} onClick={() => focus(w.id)} className={cn("flex shrink-0 items-center gap-2 border-b-2 px-3 py-1.5 font-mono text-[11px]", w.id === cur.id ? "border-info text-foreground" : "border-transparent text-muted-foreground")}>
                  {w.title}
                  <span role="button" aria-label={`Close ${w.title}`} onClick={(e) => { e.stopPropagation(); close(w.id); }}><X className="h-3 w-3" /></span>
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-3">{render(cur)}</div>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {wins.filter((w) => !w.min).map((w) => (
        <FloatWin key={w.id} w={w} onFocus={() => focus(w.id)} onClose={() => close(w.id)} onPatch={(p) => patch(w.id, p)}>{render(w)}</FloatWin>
      ))}
      <Taskbar />
    </>
  );
}

function FloatWin({ w, children, onFocus, onClose, onPatch }: { w: Win; children: ReactNode; onFocus: () => void; onClose: () => void; onPatch: (p: Partial<Win>) => void }) {
  const drag = (e: React.PointerEvent, kind: "move" | "size") => {
    if (w.max) return;
    e.preventDefault(); onFocus();
    const sx = e.clientX, sy = e.clientY, o = { x: w.x, y: w.y, w: w.w, h: w.h };
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (kind === "move") onPatch({ x: Math.max(0, Math.min(window.innerWidth - 120, o.x + dx)), y: Math.max(48, Math.min(window.innerHeight - 40, o.y + dy)) });
      else onPatch({ w: Math.max(360, o.w + dx), h: Math.max(220, o.h + dy) });
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  const style = w.max ? { left: 0, top: 48, width: "100vw", height: "calc(100vh - 84px)", zIndex: w.z } : { left: w.x, top: w.y, width: w.w, height: w.h, zIndex: w.z };
  return (
    <div role="dialog" aria-label={w.title} onPointerDown={onFocus} className="panel fixed flex flex-col" style={style}>
      <div onPointerDown={(e) => drag(e, "move")} onDoubleClick={() => onPatch({ max: !w.max })} className="flex cursor-move select-none items-center justify-between border-b border-border bg-sidebar px-2 py-1">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-info">▣ {w.title}</span>
        <div className="flex gap-1" onPointerDown={(e) => e.stopPropagation()}>
          <button aria-label="Minimize" onClick={() => onPatch({ min: true })} className="p-1 hover:bg-accent"><Minus className="h-3 w-3" /></button>
          <button aria-label={w.max ? "Restore" : "Maximize"} onClick={() => onPatch({ max: !w.max })} className="p-1 hover:bg-accent">{w.max ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}</button>
          <button aria-label="Close window" onClick={onClose} className="p-1 hover:bg-destructive hover:text-destructive-foreground"><X className="h-3 w-3" /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">{children}</div>
      {!w.max && <div aria-hidden onPointerDown={(e) => drag(e, "size")} className="absolute bottom-0 right-0 h-3 w-3 cursor-se-resize border-b-2 border-r-2 border-info/60" />}
    </div>
  );
}

function Taskbar() {
  const { wins, focus, tabbed, setTabbed, reset } = useWindows();
  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] flex h-9 items-center gap-1 overflow-x-auto border-t border-border bg-sidebar px-2">
      {wins.map((w) => (
        <button key={w.id} onClick={() => focus(w.id)} className={cn("shrink-0 border border-border px-2 py-0.5 font-mono text-[10px]", w.min ? "text-muted-foreground" : "text-foreground")}>{w.title}</button>
      ))}
      <div className="ml-auto flex shrink-0 gap-1">
        <button onClick={() => setTabbed(!tabbed)} className="border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground">{tabbed ? "FLOATING" : "TABBED"}</button>
        <button onClick={reset} className="border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground">RESET LAYOUT</button>
      </div>
    </div>
  );
}
