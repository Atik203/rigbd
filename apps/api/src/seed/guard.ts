import "../env";

/**
 * Demo seeds rewrite catalog rows and demo account passwords, so they must be
 * an explicit, deliberate operation. Production accounts can never be
 * overwritten by an accidental `pnpm seed` / `seed:team` run.
 */
export function assertDemoSeedAllowed(script: string): void {
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    console.error(
      `${script}: refusing to run. Set ALLOW_DEMO_SEED=true only when you intend to seed or overwrite demo accounts (see .env.example).`,
    );
    process.exit(1);
  }
}
