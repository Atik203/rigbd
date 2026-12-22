import Link from "next/link";

import { BoardTraces } from "@/components/board-traces";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="relative overflow-hidden">
      <BoardTraces className="pointer-events-none absolute -right-24 top-1/2 hidden h-[130%] w-[60%] -translate-y-1/2 text-trace md:block" />
      <div className="relative mx-auto flex min-h-[66vh] w-full max-w-3xl flex-col items-start justify-center px-4 py-16 sm:px-6">
        <p className="font-display text-[6.5rem] leading-none tracking-tight text-primary sm:text-[8.5rem]">404</p>
        <h1 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">This trace leads nowhere</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          That page or product does not exist, or the link has expired. Try the catalog, or let
          the Build Advisor put a PC together instead.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/catalog" className={buttonVariants({ size: "lg" })}>
            Browse catalog
          </Link>
          <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
