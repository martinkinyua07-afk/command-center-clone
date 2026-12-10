import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Emblem } from "@/components/cc/Emblem";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Operator sign-in — Panda Defence Forces" },
      { name: "description", content: "Sign in to the Panda Defence Forces command centre." },
      { property: "og:title", content: "Operator sign-in — Panda Defence Forces" },
      { property: "og:description", content: "Restricted operator access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) { setMsg("Sign-in failed. Check your email and password, or confirm your email first."); return; }
      navigate({ to: "/command-center" });
    } else {
      if (password.length < 10) { setBusy(false); setMsg("Use at least 10 characters."); return; }
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
      setBusy(false);
      setMsg(error ? "Could not create the account. The password may be too weak or already exposed in a breach." : "Check your inbox to confirm your email, then sign in. Access is granted only to approved operators.");
    }
  }

  return (
    <main className="grid-bg flex min-h-screen items-center justify-center px-4">
      <form onSubmit={submit} className="panel w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-3">
          <Emblem className="h-10 w-10" />
          <div>
            <div className="text-sm font-bold tracking-[0.18em]">PANDA DEFENCE FORCES</div>
            <div className="font-mono text-[10px] tracking-widest text-muted-foreground">{mode === "in" ? "OPERATOR SIGN-IN" : "REQUEST OPERATOR ACCOUNT"}</div>
          </div>
        </div>
        <label className="block text-xs text-muted-foreground">Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full border border-input bg-background px-3 py-2 font-mono text-sm text-foreground outline-hidden focus:border-ring" />
        </label>
        <label className="block text-xs text-muted-foreground">Password
          <input type="password" required autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full border border-input bg-background px-3 py-2 font-mono text-sm text-foreground outline-hidden focus:border-ring" />
        </label>
        {msg && <p role="status" className="border border-border bg-muted p-2 text-xs">{msg}</p>}
        <button disabled={busy} className="w-full bg-primary py-2 font-mono text-sm font-semibold tracking-wider text-primary-foreground disabled:opacity-50">
          {busy ? "…" : mode === "in" ? "SIGN IN" : "CREATE ACCOUNT"}
        </button>
        <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }} className="w-full text-xs text-muted-foreground hover:text-foreground">
          {mode === "in" ? "First time? Create your operator account" : "Already have an account? Sign in"}
        </button>
        <Link to="/" className="block text-center text-[10px] text-muted-foreground">← Back</Link>
      </form>
    </main>
  );
}
