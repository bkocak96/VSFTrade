import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { CourseIntroView } from "@/components/CourseIntro";

export const metadata: Metadata = {
  title: "VSF Course",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-248 §5: kapı bu sayfayı `course` izni olmayana `/course` adresinde verir. */
export default function CourseIntroPage() {
  return <CourseIntroView />;
}
