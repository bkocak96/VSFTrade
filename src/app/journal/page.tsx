import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { MemberPageView } from "@/components/MemberPageView";

export const metadata: Metadata = {
  title: "VSF Trading Journal",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-173: üye sayfası (yetkiler kapıda uygulanır). */
export default function JournalPage() {
  return <MemberPageView page="journal" />;
}
