import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { ChartsOnlyView } from "@/components/ChartsOnlyView";

export const metadata: Metadata = {
  title: "VSF Charts",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-172: admin dışı rollerin gördüğü tek sayfa (yetkiler kapıda uygulanır). */
export default function ChartsPage() {
  return <ChartsOnlyView />;
}
