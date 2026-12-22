import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="relative overflow-hidden bg-dotgrid">
      <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl flex-col items-start justify-center px-4 py-16 sm:px-6">
        <p className="label-mono text-primary">[ Error 404 ]</p>
        <p className="mt-2 font-display text-[7rem] leading-none tracking-tight sm:text-[9rem]">404</p>
        <h1 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">OFF THE BENCH</h1>
        <p className="mt-3 max-w-md text-sm text-muted-foreground">
          That page or product does not exist (or the link has expired). Check the catalog or
          build a PC instead.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/catalog" className={buttonVariants({ size: "lg" })}>
            <Compass aria-hidden="true" /> Browse catalog
          </Link>
          <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>
            <ArrowLeft aria-hidden="true" /> Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
