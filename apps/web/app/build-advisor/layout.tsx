import type { Metadata } from "next";
import type { ReactNode } from "react";

import { openGraphFor, twitterFor } from "@/lib/seo";

const DESCRIPTION =
  "Describe your dream PC in English, Bangla or Banglish. AI extracts your budget and requirements, you confirm them, and RigCheck assembles a compatible build from in-stock parts.";

export const metadata: Metadata = {
  title: "Build Advisor — Describe Your PC in Bangla or English",
  description: DESCRIPTION,
  keywords: [
    "AI PC builder",
    "PC build advisor",
    "Bangla PC builder",
    "custom PC Bangladesh",
    "RigCheck",
    "budget gaming PC",
    "PC build in taka",
  ],
  alternates: { canonical: "/build-advisor" },
  openGraph: openGraphFor({
    title: "Build Advisor — Describe Your PC in Bangla or English — RigBd",
    description: DESCRIPTION,
    path: "/build-advisor",
  }),
  twitter: twitterFor({ title: "Build Advisor — Describe Your PC in Bangla or English — RigBd", description: DESCRIPTION }),
};

export default function BuildAdvisorLayout({ children }: { children: ReactNode }) {
  return children;
}
