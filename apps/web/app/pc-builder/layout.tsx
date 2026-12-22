import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "PC Builder — build a compatible custom PC",
  description:
    "Pick each component part by part with live RigCheck compatibility, wattage and budget feedback, then add the whole build to your cart.",
  alternates: { canonical: "/pc-builder" },
};

export default function PcBuilderLayout({ children }: { children: ReactNode }) {
  return children;
}
