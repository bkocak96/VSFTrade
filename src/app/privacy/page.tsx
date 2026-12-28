import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy", robots: { index: false, follow: false } };

export default function PrivacyPage() {
  return <main className="p-8 text-sm">Write your own privacy notice here.</main>;
}
