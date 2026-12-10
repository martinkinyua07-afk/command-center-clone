import { createFileRoute } from "@tanstack/react-router";
import { ingestSchema, verifySignature } from "@/lib/ingest";

export const Route = createFileRoute("/api/public/laravel/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["LARAVEL_INGEST_SECRET"];
        if (!secret) return Response.json({ error: "ingest_not_configured" }, { status: 503 });
        const body = await request.text();
        if (body.length > 1_000_000) return Response.json({ error: "payload_too_large" }, { status: 413 });
        const ok = await verifySignature(secret, request.headers.get("x-panda-timestamp"), request.headers.get("x-panda-signature"), body, Math.floor(Date.now() / 1000));
        if (!ok) return Response.json({ error: "invalid_signature" }, { status: 401 });
        let parsed;
        try { parsed = ingestSchema.parse(JSON.parse(body)); } catch { return Response.json({ error: "invalid_payload" }, { status: 422 }); }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let res: { error: { message: string } | null };
        switch (parsed.type) {
          case "events":
            res = await supabaseAdmin.from("security_events").upsert(parsed.items.map((e) => ({ ...e, status: e.status ?? "new", details: (e.details ?? {}) as never })) as never, { onConflict: "external_id" });
            break;
          case "agent_status":
            res = await supabaseAdmin.from("security_agents").upsert(parsed.items.map((a) => ({ ...a, heartbeat_at: new Date().toISOString() })) as never, { onConflict: "code", ignoreDuplicates: false });
            break;
          case "agent_run":
            res = await supabaseAdmin.from("agent_runs").insert(parsed.items as never);
            break;
          case "backup":
            res = await supabaseAdmin.from("backup_jobs").insert(parsed.items as never);
            break;
          case "health":
            res = await supabaseAdmin.from("health_checks").upsert(parsed.items.map((h) => ({ ...h, checked_at: new Date().toISOString() })) as never, { onConflict: "component" });
            break;
        }
        if (res.error) { console.error("ingest", parsed.type, res.error.message); return Response.json({ error: "store_failed" }, { status: 500 }); }
        await supabaseAdmin.from("audit_log").insert({ action: `ingest.${parsed.type}`, target: "laravel", payload: { count: parsed.items.length } });
        return Response.json({ accepted: parsed.items.length, type: parsed.type });
      },
    },
  },
});
