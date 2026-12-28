import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms", robots: { index: false, follow: false } };

export default function TermsPage() {
  return <main className="p-8 text-sm">Write your own terms of use here.</main>;
}
