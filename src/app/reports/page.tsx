import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { MemberPageView } from "@/components/MemberPageView";

export const metadata: Metadata = {
  title: "VSF Reports",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-214: üye sayfası (yetkiler kapıda uygulanır). */
export default function ReportsPage() {
  return <MemberPageView page="reports" />;
}
