import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Build Advisor — describe your PC in Bangla or English",
  description:
    "Describe your dream PC in English, Bangla or Banglish. AI extracts your budget and requirements, you confirm them, and RigCheck assembles a compatible build from in-stock parts.",
  alternates: { canonical: "/build-advisor" },
};

export default function BuildAdvisorLayout({ children }: { children: ReactNode }) {
  return children;
}
