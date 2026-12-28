"use client";

import dynamic from "next/dynamic";
import { CourseFrame, openCharts } from "@/components/CourseFrame";

/**
 * US-248: dersler yalnızca istenince yüklenir. US-251: bu görünüm (`/course`) yalnızca Basic dersleri
 * getirir; İleri parçayı `CourseFullView` yükler. Kapı bu parçaları `course` izni olmayana vermez.
 */
const Course = dynamic(() => import("@/components/tabs/PriceActionClass2Tab").then((m) => m.PriceActionClass2Tab), { ssr: false });

export function CourseView() {
  return (
    <CourseFrame>
      <Course history onOpenCharts={openCharts} />
    </CourseFrame>
  );
}
