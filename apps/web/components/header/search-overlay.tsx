"use client";

import { X } from "lucide-react";

import { SearchBox, type SearchCategoryOption } from "@/components/header/search-box";
import { useModalDialog } from "@/lib/use-modal-dialog";

export function SearchOverlay({
  open,
  onClose,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  categories: SearchCategoryOption[];
}) {
  const dialogRef = useModalDialog(open, onClose);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search RigBd"
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-background p-0 text-foreground backdrop:bg-black/55"
    >
      <div className="mx-auto flex h-full w-full max-w-2xl flex-col px-4 pb-6 pt-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-display text-2xl leading-none">Search RigBd</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-1 text-foreground hover:bg-accent"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {open ? <SearchBox categories={categories} variant="overlay" autoFocus onNavigate={onClose} /> : null}
        <p className="mt-3 text-xs text-muted-foreground">Search by product name, brand or department. Press Esc to close.</p>
      </div>
    </dialog>
  );
}
