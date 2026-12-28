"use client";

import dynamic from "next/dynamic";
import { CourseFrame, openCharts } from "@/components/CourseFrame";

/** US-251: Basic + Advanced. Parça yalnızca `/course-full` sayfasındadır. */
const Course = dynamic(() => import("@/components/tabs/PriceActionClass2Full").then((m) => m.PriceActionClass2Full), { ssr: false });

export function CourseFullView() {
  return (
    <CourseFrame>
      <Course history onOpenCharts={openCharts} />
    </CourseFrame>
  );
}
