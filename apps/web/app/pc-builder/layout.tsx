import type { Metadata } from "next";
import type { ReactNode } from "react";

import { openGraphFor, twitterFor } from "@/lib/seo";

const DESCRIPTION =
  "Pick each component part by part with live RigCheck compatibility, wattage and budget feedback, then add the whole build to your cart. Works for gaming, editing, office and more.";

export const metadata: Metadata = {
  title: "PC Builder — Build a Compatible Custom PC",
  description: DESCRIPTION,
  keywords: [
    "PC builder Bangladesh",
    "custom PC builder",
    "build your own PC",
    "PC parts compatibility",
    "RigCheck",
    "gaming PC builder Dhaka",
    "budget PC builder",
  ],
  alternates: { canonical: "/pc-builder" },
  openGraph: openGraphFor({ title: "PC Builder — Build a Compatible Custom PC — RigBd", description: DESCRIPTION, path: "/pc-builder" }),
  twitter: twitterFor({ title: "PC Builder — Build a Compatible Custom PC — RigBd", description: DESCRIPTION }),
};

export default function PcBuilderLayout({ children }: { children: ReactNode }) {
  return children;
}
