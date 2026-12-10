import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  listEvents, listTable, blockIp, revokeIpBlock, updateEventStatus, verifyAuditChain, createIncident, setIncidentStatus,
} from "@/lib/command.functions";
import { Empty, Status, ago, bytes, tone, ts } from "./ui";
import { useWindows } from "./windows";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";

export const NAV: { module: string; label: string; arg?: string }[] = [
  { module: "overview", label: "Overview" },
  { module: "incidents", label: "Command & Control" },
  { module: "agents", label: "Security Agents" },
  { module: "events", label: "Threat Intelligence" },
  { module: "events", label: "Network Sentinel", arg: "network" },
  { module: "events", label: "Identity Guard", arg: "auth" },
  { module: "events", label: "Application Shield", arg: "app" },
  { module: "events", label: "Financial Integrity", arg: "finance" },
  { module: "audit", label: "Forensics & Evidence" },
  { module: "incidents", label: "Incident Response", arg: "open" },
  { module: "ipblocks", label: "Firewall & IP Intelligence" },
  { module: "backups", label: "Backup & Recovery" },
  { module: "reports", label: "Security Reports" },
  { module: "health", label: "System Diagnostics" },
  { module: "config", label: "Configuration" },
];

const inputCls = "border border-input bg-background px-2 py-1 font-mono text-[11px] text-foreground outline-hidden focus:border-ring";
const btn = "border border-border px-2 py-1 font-mono text-[10px] tracking-wider hover:bg-accent disabled:opacity-40";

function Confirm({ label, title, desc, onYes, danger }: { label: string; title: string; desc: string; onYes: () => void; danger?: boolean }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger className={`${btn} ${danger ? "text-crit" : ""}`}>{label}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{desc}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={onYes}>Confirm</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function EventStream({ category, severity: initialSev, compact, canAct, paused }: { category?: string; severity?: string; compact?: boolean; canAct: boolean; paused?: boolean }) {
  const fetchEvents = useServerFn(listEvents);
  const setStatus = useServerFn(updateEventStatus);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [sev, setSev] = useState(initialSev ?? "");
  const [cursor, setCursor] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const before = cursor[cursor.length - 1];
  const input = { limit: compact ? 25 : 50, ...(category ? { category } : {}), ...(sev ? { severity: sev } : {}), ...(q ? { q } : {}), ...(before ? { before } : {}) };
  const { data, isLoading, error } = useQuery({
    queryKey: ["events", input], queryFn: () => fetchEvents({ data: input }),
    refetchInterval: paused || before ? false : 20_000, staleTime: 10_000,
  });
  const mut = useMutation({
    mutationFn: (v: { id: string; status: "investigating" | "blocked" | "resolved" | "false_positive" }) => setStatus({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["events"] }); qc.invalidateQueries({ queryKey: ["overview"] }); toast.success("Event updated"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Update failed"),
  });
  const rows = data ?? [];
  const exportCsv = () => {
    const head = ["occurred_at", "severity", "category", "source", "actor", "ip", "description", "status"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [head.join(","), ...rows.map((r) => head.map((h) => esc(r[h])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `events-${new Date().toISOString().slice(0, 19)}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search events" placeholder="search description / source / actor" value={q} onChange={(e) => { setQ(e.target.value); setCursor([]); }} className={`${inputCls} min-w-0 flex-1`} />
        <select aria-label="Severity filter" value={sev} onChange={(e) => { setSev(e.target.value); setCursor([]); }} className={inputCls}>
          <option value="">all severities</option>{["critical", "high", "medium", "low", "info"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <button onClick={exportCsv} disabled={!rows.length} className={btn}>EXPORT CSV</button>
      </div>
      {error ? <Empty>Event feed unavailable: {error instanceof Error ? error.message : "error"}</Empty>
        : isLoading ? <Empty>Loading events…</Empty>
        : rows.length === 0 ? <Empty>No security events recorded{category ? ` in “${category}”` : ""}. Events appear here once the Laravel service sends them.</Empty>
        : (
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse font-mono text-[11px]">
              <thead className="sticky top-0 bg-card text-left text-[10px] text-muted-foreground">
                <tr>{["TIME", "SEV", "CATEGORY", "SOURCE", "ACTOR", "IP", "DESCRIPTION", "INC", "STATUS"].map((h) => <th key={h} className="border-b border-border px-1.5 py-1 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <ContextMenu key={r.id}>
                    <ContextMenuTrigger asChild>
                      <tr onClick={() => setOpen(open === r.id ? null : r.id)} className="cursor-pointer border-b border-border/50 hover:bg-accent/50">
                        <td className="whitespace-nowrap px-1.5 py-1 text-muted-foreground">{ts(r.occurred_at).slice(5)}</td>
                        <td className={`px-1.5 py-1 font-semibold uppercase ${tone(r.severity)}`}>{r.severity}</td>
                        <td className="px-1.5 py-1">{r.category}</td>
                        <td className="px-1.5 py-1">{r.source}</td>
                        <td className="max-w-28 truncate px-1.5 py-1">{r.actor ?? "—"}</td>
                        <td className="px-1.5 py-1 text-info">{r.ip ?? "—"}</td>
                        <td className="max-w-72 truncate px-1.5 py-1 font-sans">{r.description}</td>
                        <td className="px-1.5 py-1">{r.incidents?.ref ?? "—"}</td>
                        <td className="px-1.5 py-1">{r.status}</td>
                      </tr>
                    </ContextMenuTrigger>
                    {canAct && (
                      <ContextMenuContent>
                        <ContextMenuItem onSelect={() => mut.mutate({ id: r.id, status: "investigating" })}>Mark investigating</ContextMenuItem>
                        <ContextMenuItem onSelect={() => mut.mutate({ id: r.id, status: "resolved" })}>Mark resolved</ContextMenuItem>
                        <ContextMenuItem onSelect={() => mut.mutate({ id: r.id, status: "false_positive" })}>False positive</ContextMenuItem>
                      </ContextMenuContent>
                    )}
                  </ContextMenu>
                )).flatMap((el, i) => {
                  const r = rows[i];
                  return open === r?.id ? [el, (
                    <tr key={`${r.id}-d`} className="bg-muted/40"><td colSpan={9} className="p-2">
                      <div className="grid gap-1 text-[11px] sm:grid-cols-2">
                        <div>ID <span className="text-info">{r.id}</span></div>
                        <div>Approx. IP location: {r.approx_country ?? "unknown"} <span className="text-muted-foreground">(approximate, not verified identity)</span></div>
                        <div>Action taken: {r.action_taken ?? "—"}</div>
                        <pre className="col-span-full max-h-40 overflow-auto bg-background p-2 text-[10px]">{JSON.stringify(r.details, null, 2)}</pre>
                      </div>
                    </td></tr>
                  )] : [el];
                })}
              </tbody>
            </table>
          </div>
        )}
      {!compact && (
        <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground">
          <span>{rows.length} rows · bounded page</span>
          <div className="flex gap-1">
            <button className={btn} disabled={!cursor.length} onClick={() => setCursor(cursor.slice(0, -1))}>NEWER</button>
            <button className={btn} disabled={rows.length < input.limit} onClick={() => { const last = rows[rows.length - 1]; if (last) setCursor([...cursor, last.occurred_at]); }}>OLDER</button>
          </div>
        </div>
      )}
    </div>
  );
}

function useTable(table: "ip_blocks" | "incidents" | "backup_jobs" | "audit_log" | "agent_runs", agent?: string) {
  const fn = useServerFn(listTable);
  const input = { table, ...(agent ? { agent } : {}) };
  return useQuery({ queryKey: ["table", input], queryFn: () => fn({ data: input }), staleTime: 15_000 });
}

export function IpBlocks({ canAct }: { canAct: boolean }) {
  const { data, isLoading } = useTable("ip_blocks");
  const block = useServerFn(blockIp); const revoke = useServerFn(revokeIpBlock);
  const qc = useQueryClient();
  const [ip, setIp] = useState(""); const [reason, setReason] = useState(""); const [hours, setHours] = useState("24");
  const done = () => { qc.invalidateQueries({ queryKey: ["table"] }); qc.invalidateQueries({ queryKey: ["overview"] }); };
  const add = useMutation({ mutationFn: () => block({ data: { ip: ip.trim(), reason, ...(hours ? { hours: Number(hours) } : {}) } }), onSuccess: () => { done(); setIp(""); setReason(""); toast.success("IP blocked at application level"); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Failed") });
  const rm = useMutation({ mutationFn: (id: string) => revoke({ data: { id } }), onSuccess: () => { done(); toast.success("Block revoked"); } });
  return (
    <div className="space-y-3">
      <p className="border border-warn/40 bg-warn/10 p-2 font-mono text-[10px] text-warn">
        Blocks created here are APPLICATION-LEVEL records. Host firewall (nftables/UFW) enforcement is NOT AVAILABLE until the Laravel firewall adapter reports in.
      </p>
      {canAct && (
        <div className="flex flex-wrap gap-2">
          <input aria-label="IP address" placeholder="203.0.113.7" value={ip} onChange={(e) => setIp(e.target.value)} className={inputCls} />
          <input aria-label="Reason" placeholder="reason" value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputCls} flex-1`} />
          <input aria-label="Hours" type="number" min={1} value={hours} onChange={(e) => setHours(e.target.value)} className={`${inputCls} w-20`} />
          <Confirm label="BLOCK IP" title={`Block ${ip || "this IP"}?`} desc="The address is recorded as blocked at application level and the action is written to the audit chain." onYes={() => add.mutate()} danger />
        </div>
      )}
      {isLoading ? <Empty>Loading…</Empty> : !data?.length ? <Empty>No IP blocks recorded.</Empty> : (
        <table className="w-full font-mono text-[11px]"><thead className="text-left text-[10px] text-muted-foreground"><tr><th>IP</th><th>REASON</th><th>SCOPE</th><th>ENFORCED</th><th>EXPIRES</th><th>STATE</th><th /></tr></thead>
          <tbody>{data.map((b) => {
            const active = !b.revoked_at && (!b.expires_at || new Date(b.expires_at) > new Date());
            return (
              <tr key={b.id} className="border-t border-border/50">
                <td className="py-1 text-info">{b.ip}</td><td className="font-sans">{b.reason}</td><td>{b.scope}</td>
                <td className={b.enforced ? "text-ok" : "text-idle"}>{b.enforced ? "HOST" : "APP ONLY"}</td>
                <td>{b.expires_at ? ts(b.expires_at).slice(5, 16) : "never"}</td>
                <td className={active ? "text-crit" : "text-idle"}>{active ? "ACTIVE" : "INACTIVE"}</td>
                <td>{canAct && active && <Confirm label="REVOKE" title="Revoke block?" desc="Traffic from this address will be allowed again." onYes={() => rm.mutate(b.id)} />}</td>
              </tr>);
          })}</tbody></table>
      )}
    </div>
  );
}

export function Incidents({ canAct, onlyOpen }: { canAct: boolean; onlyOpen?: boolean }) {
  const { data, isLoading } = useTable("incidents");
  const create = useServerFn(createIncident); const setSt = useServerFn(setIncidentStatus);
  const qc = useQueryClient();
  const [title, setTitle] = useState(""); const [sev, setSev] = useState<"low" | "medium" | "high" | "critical">("medium");
  const done = () => { qc.invalidateQueries({ queryKey: ["table"] }); qc.invalidateQueries({ queryKey: ["overview"] }); };
  const add = useMutation({ mutationFn: () => create({ data: { title, severity: sev } }), onSuccess: (r) => { done(); setTitle(""); toast.success(`Opened ${r.ref}`); }, onError: (e) => toast.error(e instanceof Error ? e.message : "Failed") });
  const st = useMutation({ mutationFn: (v: { id: string; status: "open" | "investigating" | "containment" | "closed" }) => setSt({ data: v }), onSuccess: done });
  const rows = (data ?? []).filter((i) => !onlyOpen || i.status !== "closed");
  return (
    <div className="space-y-3">
      {canAct && (
        <form onSubmit={(e) => { e.preventDefault(); if (title.length >= 3) add.mutate(); }} className="flex flex-wrap gap-2">
          <input aria-label="Incident title" placeholder="new incident title" value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} flex-1`} />
          <select aria-label="Incident severity" value={sev} onChange={(e) => setSev(e.target.value as typeof sev)} className={inputCls}>{["low", "medium", "high", "critical"].map((s) => <option key={s}>{s}</option>)}</select>
          <button className={btn} disabled={title.length < 3}>OPEN INCIDENT</button>
        </form>
      )}
      {isLoading ? <Empty>Loading…</Empty> : !rows.length ? <Empty>No {onlyOpen ? "open " : ""}incidents recorded.</Empty> : (
        <table className="w-full font-mono text-[11px]"><thead className="text-left text-[10px] text-muted-foreground"><tr><th>REF</th><th>TITLE</th><th>SEV</th><th>STATUS</th><th>OPENED</th><th /></tr></thead>
          <tbody>{rows.map((i) => (
            <tr key={i.id} className="border-t border-border/50">
              <td className="py-1 text-info">{i.ref}</td><td className="font-sans">{i.title}</td><td className={`uppercase ${tone(i.severity)}`}>{i.severity}</td><td>{i.status}</td><td>{ago(i.opened_at)}</td>
              <td>{canAct && i.status !== "closed" && (
                <select aria-label={`Status of ${i.ref}`} value={i.status} onChange={(e) => st.mutate({ id: i.id, status: e.target.value as "open" })} className={inputCls}>
                  {["open", "investigating", "containment", "closed"].map((s) => <option key={s}>{s}</option>)}
                </select>)}</td>
            </tr>))}</tbody></table>
      )}
    </div>
  );
}

export function Backups() {
  const { data, isLoading } = useTable("backup_jobs");
  if (isLoading) return <Empty>Loading…</Empty>;
  if (!data?.length) return <Empty>No backup jobs reported. Recovery readiness: UNKNOWN. A restore test must pass before readiness can be claimed.</Empty>;
  return (
    <table className="w-full font-mono text-[11px]"><thead className="text-left text-[10px] text-muted-foreground"><tr><th>STARTED</th><th>STATUS</th><th>VERIFICATION</th><th>SIZE</th><th>RESTORE TEST</th></tr></thead>
      <tbody>{data.map((b) => (
        <tr key={b.id} className="border-t border-border/50"><td className="py-1">{ts(b.started_at)}</td><td className={b.status === "failed" ? "text-crit" : ""}>{b.status}</td><td><Status state={b.verification} /></td><td>{bytes(b.size_bytes)}</td>
          <td className={b.restore_test_passed ? "text-ok" : b.restore_test_passed === false ? "text-crit" : "text-idle"}>{b.restore_tested_at ? `${b.restore_test_passed ? "PASSED" : "FAILED"} ${ago(b.restore_tested_at)}` : "NEVER TESTED"}</td></tr>))}</tbody></table>
  );
}

export function Audit() {
  const { data, isLoading } = useTable("audit_log");
  const verify = useServerFn(verifyAuditChain);
  const v = useMutation({ mutationFn: () => verify() });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => v.mutate()} disabled={v.isPending} className={btn}>{v.isPending ? "VERIFYING…" : "VERIFY AUDIT CHAIN"}</button>
        {v.data && (v.data.broken_at == null
          ? <span className="font-mono text-[11px] text-ok">INTACT · {v.data.total} entries verified {ts(v.data.verifiedAt)}</span>
          : <span className="font-mono text-[11px] text-crit">TAMPER DETECTED at entry #{v.data.broken_at}</span>)}
        {v.error && <span className="font-mono text-[11px] text-crit">Verification failed</span>}
      </div>
      {isLoading ? <Empty>Loading…</Empty> : !data?.length ? <Empty>No audit entries yet.</Empty> : (
        <table className="w-full font-mono text-[11px]"><thead className="text-left text-[10px] text-muted-foreground"><tr><th>#</th><th>AT</th><th>ACTION</th><th>TARGET</th><th>HASH</th></tr></thead>
          <tbody>{data.map((a) => (
            <tr key={a.id} className="border-t border-border/50"><td className="py-1">{a.id}</td><td>{ts(a.at)}</td><td className="text-info">{a.action}</td><td className="max-w-40 truncate">{a.target}</td><td className="text-muted-foreground">{String(a.hash).slice(0, 16)}…</td></tr>))}</tbody></table>
      )}
    </div>
  );
}

export function AgentConsole({ agent }: { agent: any }) {
  const { data, isLoading } = useTable("agent_runs", agent.code);
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-2 font-mono text-[11px] sm:grid-cols-2">
        <div>STATE <Status state={agent.effective_state} /></div>
        <div>CONFIGURED {agent.configured ? <span className="text-ok">YES</span> : <span className="text-idle">NO</span>}</div>
        <div>LAST RUN {agent.last_run_at ? ts(agent.last_run_at) : "never"}</div>
        <div>NEXT RUN {agent.next_run_at ? ts(agent.next_run_at) : "not scheduled"}</div>
        <div>LAST RESULT {agent.last_result ?? "—"}</div>
        <div>FINDINGS {agent.findings_count}</div>
        <div className="col-span-full text-muted-foreground">Mission: <span className="font-sans">{agent.mission}</span></div>
      </div>
      <p className="border border-border p-2 font-mono text-[10px] text-muted-foreground">Commands & defensive actions: NOT IMPLEMENTED — the agent runtime lives in the Laravel service; see the API contract (POST /api/security/agents/{"{code}"}/run).</p>
      <h3 className="font-mono text-[10px] tracking-widest text-muted-foreground">SCAN HISTORY</h3>
      {isLoading ? <Empty>Loading…</Empty> : !data?.length ? <Empty>No executions recorded.</Empty> : (
        <table className="w-full font-mono text-[11px]"><tbody>{data.map((r) => (
          <tr key={r.id} className="border-t border-border/50"><td className="py-1">{ts(r.started_at)}</td><td className={r.status === "failed" ? "text-crit" : r.status === "success" ? "text-ok" : ""}>{r.status}</td><td>{r.findings} findings</td><td className="font-sans">{r.summary}</td></tr>))}</tbody></table>
      )}
    </div>
  );
}

export function NotImplemented({ what }: { what: string }) {
  return <Empty>{what}: NOT IMPLEMENTED. This needs the Laravel service endpoint described in the API contract.</Empty>;
}

export function Health({ health }: { health: any[] }) {
  const sorted = useMemo(() => [...health].sort((a, b) => a.component.localeCompare(b.component)), [health]);
  return (
    <table className="w-full font-mono text-[11px]"><tbody>{sorted.map((h) => (
      <tr key={h.component} className="border-t border-border/50"><td className="py-1 uppercase">{h.component.replace(/_/g, " ")}</td><td><Status state={h.status} /></td><td className="font-sans text-muted-foreground">{h.detail ?? ""}</td><td className="text-muted-foreground">{ago(h.checked_at)}</td></tr>))}</tbody></table>
  );
}

export function Config({ roles, email }: { roles: string[]; email: string | null }) {
  return (
    <div className="space-y-2 font-mono text-[11px]">
      <div>OPERATOR <span className="text-info">{email}</span></div>
      <div>ROLES {roles.join(", ") || "none"}</div>
      <div>INGEST ENDPOINT <span className="text-info">POST /api/public/laravel/ingest</span> (HMAC-SHA256 signed, ±300s replay window)</div>
      <p className="font-sans text-muted-foreground">Role management, MFA policy and agent schedules are configured in the Laravel service (see API contract).</p>
    </div>
  );
}

export function useOpen() { return useWindows().open; }
