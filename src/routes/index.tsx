import { createFileRoute, Link } from "@tanstack/react-router";
import { Emblem } from "@/components/cc/Emblem";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Panda Defence Forces — Command Centre" },
      { name: "description", content: "Restricted operator access. Detect · Defend · Contain · Preserve · Recover." },
      { property: "og:title", content: "Panda Defence Forces — Command Centre" },
      { property: "og:description", content: "Restricted operator access." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div className="panel w-full max-w-md p-8 text-center">
        <Emblem className="mx-auto h-16 w-16" />
        <h1 className="mt-4 text-2xl font-bold tracking-[0.2em]">PANDA DEFENCE FORCES</h1>
        <p className="mt-2 font-mono text-xs tracking-widest text-info">DETECT · DEFEND · CONTAIN · PRESERVE · RECOVER</p>
        <p className="mt-6 text-sm text-muted-foreground">Restricted system. Authorised operators only. All access is recorded.</p>
        <Link to="/auth" className="mt-6 inline-flex w-full items-center justify-center bg-primary px-4 py-2.5 font-mono text-sm font-semibold tracking-wider text-primary-foreground hover:bg-primary/90">
          OPERATOR SIGN-IN
        </Link>
      </div>
    </main>
  );
}
