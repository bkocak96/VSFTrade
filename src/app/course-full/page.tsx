import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { CourseFullView } from "@/components/CourseFullView";

export const metadata: Metadata = {
  title: "VSF Course",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-251: kapı bu sayfayı `courseAdvanced` izni olana `/course` adresinde verir. */
export default function CourseFullPage() {
  return <CourseFullView />;
}
