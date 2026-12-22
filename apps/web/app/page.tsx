import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-start justify-center gap-6 px-6 py-16">
      <p className="text-sm font-medium text-muted-foreground">Phase 0 scaffold</p>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        RigBd — Tech Shop &amp; Custom PC Builder
      </h1>
      <p className="max-w-2xl text-base text-muted-foreground">
        Shop components, laptops, monitors, gaming gear and gadgets — or describe your
        budget and use case and get a compatibility-verified PC build. Demo prices and
        stock are illustrative.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg">Browse catalog (Phase 1)</Button>
        <Button size="lg" variant="outline">
          Try Build Advisor (Phase 3)
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        API health: <code>/api/v1/health</code> · Blueprint:{" "}
        <code>docs/PROJECT_BLUEPRINT.md</code>
      </p>
    </main>
  );
}
