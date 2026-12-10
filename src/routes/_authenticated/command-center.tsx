import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Area, AreaChart, Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Bell, Expand, LogOut, Menu, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getMe, getOverview } from "@/lib/command.functions";
import { freshness } from "@/lib/posture";
import { Emblem } from "@/components/cc/Emblem";
import { Empty, Panel, Status, ago, bytes, tone, ts } from "@/components/cc/ui";
import { WindowLayer, WindowProvider, useWindows, type Win } from "@/components/cc/windows";
import { AgentConsole, Audit, Backups, Config, EventStream, Health, Incidents, IpBlocks, NAV, NotImplemented } from "@/components/cc/modules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/command-center")({
  head: () => ({
    meta: [
      { title: "Command Centre — Panda Defence Forces" },
      { name: "description", content: "Live security posture, threats, agents and recovery." },
      { property: "og:title", content: "Command Centre — Panda Defence Forces" },
      { property: "og:description", content: "Live security posture, threats, agents and recovery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Page,
});

function Page() {
  const me = useServerFn(getMe);
  const { data, isLoading, error } = useQuery({ queryKey: ["me"], queryFn: () => me(), staleTime: 60_000 });
  if (isLoading) return <div className="grid-bg flex min-h-screen items-center justify-center font-mono text-xs text-muted-foreground">AUTHENTICATING OPERATOR…</div>;
  if (error || !data) return <Denied text="Could not verify your session." />;
  if (!data.staff) return <Denied text={`${data.email ?? "This account"} has no operator role. Access denied and recorded.`} />;
  return <WindowProvider><Shell me={data} /></WindowProvider>;
}

function Denied({ text }: { text: string }) {
  const navigate = useNavigate();
  return (
    <main className="grid-bg flex min-h-screen items-center justify-center px-4">
      <div className="panel max-w-md p-6 text-center">
        <Emblem className="mx-auto h-12 w-12" />
        <h1 className="mt-3 font-mono text-sm font-bold tracking-widest text-crit">ACCESS DENIED</h1>
        <p className="mt-2 text-sm text-muted-foreground">{text}</p>
        <button onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); }} className="mt-4 border border-border px-3 py-1.5 font-mono text-xs">SIGN OUT</button>
      </div>
    </main>
  );
}

type Me = Awaited<ReturnType<typeof getMe>>;

function Shell({ me }: { me: Me }) {
  const overviewFn = useServerFn(getOverview);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { open } = useWindows();
  const [rail, setRail] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [paused, setPaused] = useState(false);
  const [realtime, setRealtime] = useState<"CONNECTING" | "LIVE" | "DOWN">("CONNECTING");
  const [search, setSearch] = useState("");
  const ov = useQuery({ queryKey: ["overview"], queryFn: () => overviewFn(), refetchInterval: 30_000, staleTime: 15_000, retry: 1 });

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (paused) return;
    const ch = supabase.channel("security-events")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "security_events" }, () => {
        qc.invalidateQueries({ queryKey: ["events"] }); qc.invalidateQueries({ queryKey: ["overview"] });
      })
      .subscribe((s) => setRealtime(s === "SUBSCRIBED" ? "LIVE" : s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED" ? "DOWN" : "CONNECTING"));
    return () => { supabase.removeChannel(ch); };
  }, [paused, qc]);

  const signOut = async () => { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: "/auth", replace: true }); };
  const d = ov.data;
  const posture = d?.posture ?? "UNKNOWN";
  const fresh = freshness(d?.latestEventAt ?? null, now);
  const apiState = ov.error ? "DOWN" : d ? (now - new Date(d.polledAt).getTime() > 90_000 ? "STALE" : "OK") : "CONNECTING";
  const canAct = me.canAct;

  const render = (w: Win) => {
    switch (w.module) {
      case "events": return <EventStream canAct={canAct} {...(w.arg && w.arg !== "critical" ? { category: w.arg } : {})} {...(w.arg === "critical" ? { severity: "critical" } : {})} />;
      case "incidents": return <Incidents canAct={canAct} onlyOpen={w.arg === "open"} />;
      case "ipblocks": return <IpBlocks canAct={canAct} />;
      case "backups": return <Backups />;
      case "audit": return <Audit />;
      case "health": return <Health health={d?.health ?? []} />;
      case "config": return <Config roles={me.roles} email={me.email} />;
      case "reports": return <NotImplemented what="Scheduled security reports" />;
      case "agents": return <AgentGrid agents={d?.agents ?? []} onOpen={(a) => open("agent", a.name, a.code)} />;
      case "agent": { const a = d?.agents.find((x: any) => x.code === w.arg); return a ? <AgentConsole agent={a} /> : <Empty>Agent not found.</Empty>; }
      default: return <Empty>Unknown module.</Empty>;
    }
  };

  return (
    <div className="grid-bg relative min-h-screen pb-10">
      <div aria-hidden className="scanline pointer-events-none fixed inset-x-0 top-0 h-40" />
      {/* Global command header */}
      <header className="sticky top-0 z-50 flex h-12 items-center gap-3 border-b border-border bg-sidebar/95 px-3 backdrop-blur">
        <button aria-label="Toggle navigation" onClick={() => setRail(!rail)} className="p-1 text-muted-foreground hover:text-foreground"><Menu className="h-4 w-4" /></button>
        <Emblem className="h-7 w-7 shrink-0" />
        <div className="hidden min-w-0 lg:block">
          <div className="truncate text-xs font-bold tracking-[0.2em]">PANDA DEFENCE FORCES</div>
          <div className="truncate font-mono text-[9px] tracking-widest text-info">DETECT · DEFEND · CONTAIN · PRESERVE · RECOVER</div>
        </div>
        <button onClick={() => open("incidents", "Incident Console", "open")} className={cn("ml-2 border px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest", tone(posture), "border-current")}>
          POSTURE {posture}
        </button>
        <form onSubmit={(e) => { e.preventDefault(); if (search) open("events", `Search: ${search}`, undefined); }} className="ml-auto hidden items-center gap-1 border border-border px-2 md:flex">
          <Search className="h-3 w-3 text-muted-foreground" />
          <input aria-label="Global search" placeholder="search events…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-40 bg-transparent py-1 font-mono text-[11px] outline-hidden" />
        </form>
        <div className="hidden items-center gap-3 font-mono text-[10px] xl:flex">
          <span>API <Status state={apiState} /></span>
          <span>STREAM <Status state={paused ? "IDLE" : realtime === "LIVE" ? "LIVE" : realtime === "DOWN" ? "DOWN" : "UNKNOWN"} /></span>
          <span className="text-muted-foreground">{new Date(now).toISOString().slice(11, 19)} UTC</span>
        </div>
        <button aria-label="Notifications" onClick={() => open("events", "Critical Events", "critical")} className="relative p-1 text-muted-foreground hover:text-foreground">
          <Bell className="h-4 w-4" />
          {!!d?.metrics.criticalIncidents && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-crit" />}
        </button>
        <button aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} className="hidden p-1 text-muted-foreground hover:text-foreground sm:block"><Expand className="h-4 w-4" /></button>
        <div className="hidden min-w-0 text-right sm:block">
          <div className="max-w-40 truncate font-mono text-[10px]">{me.email}</div>
          <div className="font-mono text-[9px] uppercase text-info">{me.roles.join(" · ")}</div>
        </div>
        <button aria-label="Sign out" onClick={signOut} className="p-1 text-muted-foreground hover:text-crit"><LogOut className="h-4 w-4" /></button>
      </header>

      <div className="flex">
        {rail && (
          <nav aria-label="Modules" className="sticky top-12 hidden h-[calc(100vh-3rem)] w-52 shrink-0 overflow-y-auto border-r border-border bg-sidebar/80 py-2 md:block">
            {NAV.map((n, i) => (
              <button key={n.label} onClick={() => (n.module === "overview" ? window.scrollTo({ top: 0, behavior: "smooth" }) : open(n.module, n.label, n.arg))}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-sidebar-foreground hover:bg-sidebar-accent">
                <span className="font-mono text-[9px] text-info">{String(i + 1).padStart(2, "0")}</span>{n.label}
              </button>
            ))}
          </nav>
        )}

        <main className="min-w-0 flex-1 space-y-3 p-3">
          {/* Telemetry strip */}
          <div className="panel flex flex-wrap gap-x-5 gap-y-1 px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
            <span>LATEST EVENT <span className="text-foreground">{d?.latestEventAt ? ts(d.latestEventAt) : "none"}</span></span>
            <span>LAST POLL <span className="text-foreground">{d ? ago(d.polledAt, now) : "—"}</span></span>
            <span>API <Status state={apiState} /></span>
            <span>DATA FRESHNESS <Status state={fresh} /></span>
            <span>INGESTION <Status state={d?.health.find((h: any) => h.component === "laravel_api")?.status ?? "NOT CONFIGURED"} /></span>
            <span>QUEUE <Status state={d?.health.find((h: any) => h.component === "queue")?.status ?? "NOT CONFIGURED"} /></span>
            <span>AGENT ACTIVITY <span className="text-foreground">{d ? ago(d.agents.map((a: any) => a.last_run_at).filter(Boolean).sort().pop() ?? null, now) : "—"}</span></span>
          </div>

          {ov.error && <div className="panel border-crit p-3 font-mono text-xs text-crit">Overview API unavailable. Showing nothing rather than stale numbers. Retrying every 30s.</div>}

          {/* MATRIX 01 */}
          <Panel code="M01" title="GLOBAL SECURITY POSTURE" right={<Status state={posture} />}>
            <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-9">
              <Metric label="Posture" value={posture} toneKey={posture} onClick={() => open("incidents", "Incident Console", "open")} />
              <Metric label="Active incidents" value={d?.metrics.activeIncidents} onClick={() => open("incidents", "Incident Console", "open")} />
              <Metric label="Critical incidents" value={d?.metrics.criticalIncidents} toneKey={d?.metrics.criticalIncidents ? "critical" : undefined} onClick={() => open("events", "Critical Events", "critical")} />
              <Metric label="Detections 24h" value={d?.metrics.detections24h} onClick={() => open("events", "Threat Intelligence")} />
              <Metric label="Failed auth 24h" value={d?.metrics.failedAuth24h} onClick={() => open("events", "Identity Guard", "auth")} />
              <Metric label="Blocked IPs" value={d?.metrics.blockedIps} onClick={() => open("ipblocks", "Firewall & IP Intelligence")} />
              <Metric label="Active quarantines" value={d?.metrics.activeQuarantines} onClick={() => open("events", "Quarantines", "quarantine")} />
              <Metric label="Agents available" value={d ? `${d.metrics.agentsAvailable}/${d.metrics.agentsTotal}` : undefined} onClick={() => open("agents", "Agent Manager")} />
              <Metric label="Last verified backup" value={d ? (d.metrics.lastVerifiedBackup ? ago(d.metrics.lastVerifiedBackup, now) : "NONE") : undefined} onClick={() => open("backups", "Backup Manager")} />
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
            {/* MATRIX 02 */}
            <Panel code="M02" title="LIVE THREAT RADAR · 24H" className="xl:col-span-7" right={d && <span className="font-mono text-[10px] text-muted-foreground">{d.sampled} events{d.sampleCapped ? " (capped)" : ""}</span>}>
              {isLoadingOrEmpty(ov.isLoading, d?.sampled) ?? (
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="h-40 md:col-span-2">
                    <ResponsiveContainer>
                      <AreaChart data={d!.hours.map((h: any) => ({ ...h, t: h.hour.slice(11, 13) }))}>
                        <XAxis dataKey="t" stroke="var(--muted-foreground)" fontSize={10} tickLine={false} />
                        <YAxis stroke="var(--muted-foreground)" fontSize={10} width={28} allowDecimals={false} />
                        <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", fontSize: 11 }} />
                        <Area type="monotone" dataKey="total" stroke="var(--info)" fill="var(--info)" fillOpacity={0.15} isAnimationActive={false} />
                        <Area type="monotone" dataKey="high" stroke="var(--crit)" fill="var(--crit)" fillOpacity={0.2} isAnimationActive={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="h-32">
                    <ResponsiveContainer>
                      <BarChart data={["critical", "high", "medium", "low", "info"].map((s) => ({ s, n: d!.severity[s] ?? 0 }))}>
                        <XAxis dataKey="s" fontSize={10} stroke="var(--muted-foreground)" tickLine={false} />
                        <Bar dataKey="n" fill="var(--warn)" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1 font-mono text-[11px]">
                    {Object.entries(d!.categories).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => (
                      <button key={k} onClick={() => open("events", `Category: ${k}`, k)} className="flex w-full justify-between hover:text-info"><span>{k}</span><span>{v}</span></button>
                    ))}
                    <div className="border-t border-border pt-1 text-muted-foreground">BLOCKED {d!.blockedVsInvestigated.blocked} · INVESTIGATED {d!.blockedVsInvestigated.investigated}</div>
                  </div>
                </div>
              )}
            </Panel>

            <Panel code="M02·G" title="APPROX. IP GEOLOCATION" className="xl:col-span-5">
              <GeoPlot points={d?.geo ?? []} />
            </Panel>
          </div>

          {/* MATRIX 03 */}
          <Panel code="M03" title="DEFENCE AGENT MATRIX">
            {d ? <AgentGrid agents={d.agents} onOpen={(a) => open("agent", a.name, a.code)} /> : <Empty>Loading agents…</Empty>}
          </Panel>

          {/* MATRIX 04 */}
          <Panel code="M04" title="LIVE EVENT STREAM" className="h-[440px]" right={
            <button onClick={() => setPaused(!paused)} className="border border-border px-2 py-0.5 font-mono text-[10px]">{paused ? "▶ RESUME" : "❚❚ PAUSE"}</button>
          }>
            <EventStream compact canAct={canAct} paused={paused} />
          </Panel>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            <Panel code="M05" title="NETWORK DEFENCE" className="xl:col-span-4">
              <Rows rows={[
                ["Blocked IPs (app level)", d?.metrics.blockedIps, () => open("ipblocks", "Firewall & IP Intelligence")],
                ["Rate-limit / network events", d?.categories["network"] ?? 0, () => open("events", "Network Sentinel", "network")],
                ["Host firewall adapter", d?.health.find((h: any) => h.component === "host_firewall")?.status ?? "NOT CONFIGURED", () => open("health", "System Health")],
              ]} />
            </Panel>
            <Panel code="M06" title="IDENTITY SECURITY" className="xl:col-span-4">
              <Rows rows={[
                ["Failed logins 24h", d?.metrics.failedAuth24h, () => open("events", "Identity Guard", "auth")],
                ["Auth events 24h", d?.categories["auth"] ?? 0, () => open("events", "Identity Guard", "auth")],
                ["Active sessions / MFA coverage", "NOT IMPLEMENTED", () => open("config", "Configuration")],
              ]} />
            </Panel>
            <Panel code="M07" title="FINANCIAL INTEGRITY · READ-ONLY" className="xl:col-span-4">
              <Rows rows={[
                ["Reconciliation findings 24h", d?.categories["finance"] ?? 0, () => open("events", "Financial Integrity", "finance")],
                ["Ledger Sentinel", d?.agents.find((a: any) => a.code === "ledger_sentinel")?.effective_state ?? "—", () => open("agent", "LEDGER SENTINEL", "ledger_sentinel")],
              ]} />
              <p className="mt-2 font-mono text-[9px] text-muted-foreground">Monitoring never changes balances, payments, contributions or penalties.</p>
            </Panel>
            <Panel code="M08" title="EVIDENCE & FORENSICS" className="xl:col-span-4">
              <Rows rows={[["Audit chain", "VERIFY ON DEMAND", () => open("audit", "Audit Explorer")], ["Evidence Keeper", d?.agents.find((a: any) => a.code === "evidence_keeper")?.effective_state ?? "—", () => open("agent", "EVIDENCE KEEPER", "evidence_keeper")]]} />
            </Panel>
            <Panel code="M09" title="BACKUP & RECOVERY" className="xl:col-span-4">
              <Rows rows={[
                ["Latest backup", d?.backups[0] ? `${d.backups[0].status} · ${ago(d.backups[0].started_at, now)}` : "NONE REPORTED", () => open("backups", "Backup Manager")],
                ["Verification", d?.backups[0]?.verification ?? "UNVERIFIED", () => open("backups", "Backup Manager")],
                ["Size", bytes(d?.backups[0]?.size_bytes), () => open("backups", "Backup Manager")],
                ["Recovery readiness", d?.recovery ?? "UNKNOWN", () => open("backups", "Backup Manager")],
              ]} />
            </Panel>
            <Panel code="M10" title="SYSTEM HEALTH" className="xl:col-span-4">
              {d ? <Health health={d.health} /> : <Empty>Loading…</Empty>}
            </Panel>
          </div>
        </main>
      </div>
      <WindowLayer render={render} />
    </div>
  );
}

function isLoadingOrEmpty(loading: boolean, n: number | undefined) {
  if (loading) return <Empty>Loading telemetry…</Empty>;
  if (!n) return <Empty>No security events in the last 24 hours.</Empty>;
  return null;
}

function Metric({ label, value, onClick, toneKey }: { label: string; value: string | number | undefined; onClick: () => void; toneKey?: string | undefined }) {
  return (
    <button onClick={onClick} className="bg-card p-2.5 text-left hover:bg-accent">
      <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className={cn("mt-1 font-mono text-lg font-semibold", toneKey ? tone(toneKey) : "text-foreground")}>{value ?? "…"}</div>
    </button>
  );
}

function Rows({ rows }: { rows: [string, string | number | undefined, () => void][] }) {
  return (
    <div className="divide-y divide-border/60">
      {rows.map(([k, v, fn]) => (
        <button key={k} onClick={fn} className="flex w-full items-center justify-between gap-2 py-1.5 text-left text-xs hover:text-info">
          <span className="min-w-0 truncate text-muted-foreground">{k}</span>
          {typeof v === "string" && /^[A-Z _]+$/.test(v) ? <Status state={v} /> : <span className="shrink-0 font-mono">{v ?? "…"}</span>}
        </button>
      ))}
    </div>
  );
}

function AgentGrid({ agents, onOpen }: { agents: any[]; onOpen: (a: any) => void }) {
  return (
    <div className="grid grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-5">
      {agents.map((a, i) => (
        <button key={a.code} onClick={() => onOpen(a)} className="bg-card p-2.5 text-left hover:bg-accent">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] text-info">AGT-{String(i + 1).padStart(2, "0")}</span>
            <Status state={a.effective_state} />
          </div>
          <div className="mt-1 truncate text-xs font-bold tracking-wider">{a.name}</div>
          <div className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground">{a.mission}</div>
          <div className="mt-1.5 grid grid-cols-2 font-mono text-[9px] text-muted-foreground">
            <span>LAST {a.last_run_at ? ago(a.last_run_at) : "never"}</span>
            <span className="text-right">FINDINGS {a.findings_count}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function GeoPlot({ points }: { points: { lat: number; lon: number; country: string | null; count: number }[] }) {
  if (!points.length) return <Empty>No events carry approximate IP location data.</Empty>;
  const max = Math.max(...points.map((p) => p.count));
  return (
    <div>
      <svg viewBox="0 0 360 180" className="w-full border border-border bg-background" role="img" aria-label="Approximate IP locations">
        {[...Array(11)].map((_, i) => <line key={`v${i}`} x1={i * 36} y1={0} x2={i * 36} y2={180} stroke="var(--grid-line)" />)}
        {[...Array(6)].map((_, i) => <line key={`h${i}`} x1={0} y1={i * 36} x2={360} y2={i * 36} stroke="var(--grid-line)" />)}
        <line x1={0} y1={90} x2={360} y2={90} stroke="var(--border)" />
        {points.map((p, i) => (
          <circle key={i} cx={p.lon + 180} cy={90 - p.lat} r={2 + (p.count / max) * 6} fill="var(--crit)" fillOpacity={0.5} stroke="var(--crit)">
            <title>{`${p.country ?? "??"} · ${p.count} events (approximate)`}</title>
          </circle>
        ))}
      </svg>
      <p className="mt-1 font-mono text-[9px] text-muted-foreground">Approximate IP geolocation only. Not a verified attacker identity or physical location.</p>
    </div>
  );
}
