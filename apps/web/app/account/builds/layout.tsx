import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "My builds",
  description: "Saved PC builds from the RigBd Build Advisor and manual PC Builder — rename, share, remix or add to cart.",
  robots: { index: false, follow: false },
};

export default function AccountBuildsLayout({ children }: { children: ReactNode }) {
  return children;
}
