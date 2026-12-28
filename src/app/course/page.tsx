import type { Metadata, Viewport } from "next";
import { memberViewport } from "@/lib/member-viewport";
import { CourseView } from "@/components/CourseView";

export const metadata: Metadata = {
  title: "VSF Course",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = memberViewport;

/** US-248: eğitim; kapı sayfayı ve parçalarını yalnızca `course` iznine verir. */
export default function CoursePage() {
  return <CourseView />;
}
