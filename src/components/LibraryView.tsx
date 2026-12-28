"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Lock } from "lucide-react";
import { signIn } from "@/components/AuthCorner";
import { LibraryFrame, type LibrarySection } from "@/components/LibraryFrame";
import { ReportsTeaser } from "@/components/ReportsTeaser";
import { useLanguage } from "@/lib/i18n";
import { COURSE } from "@/lib/library-name";
import { SEGMENT } from "@/lib/member-controls";
import { PAGE_PLAN } from "@/lib/page-plans";
import type { GateAccess } from "@/lib/use-gate-access";

/** US-220: rapor listesi yalnızca izni olana yüklenir; tanıtımda kodu da isteği de yoktur. */
const MemberReports = dynamic(() => import("@/components/MemberReports").then((m) => m.MemberReports), { ssr: false });

const readSection = (): LibrarySection =>
  new URLSearchParams(window.location.search).get("section") === "reports" ? "reports" : "course";

/** US-247: `/library`. Kilitli tanıtımlar ve raporlar; dersler `/library/course`'tadır. */
export function LibraryView() {
  return <LibraryFrame section={readSection}>{(access, section) => <Body access={access} section={section} />}</LibraryFrame>;
}

function Body({ access, section }: { access: GateAccess; section: LibrarySection }) {
  const { isEn } = useLanguage();
  const toCourse = section === "course" && access.course === true;
  React.useEffect(() => {
    if (toCourse) window.location.replace("/library/course");
  }, [toCourse]);
  if (toCourse) return null;
  if (section === "reports" && access.reports) return <MemberReports owner={access.owner === true} />;

  const signInButton = access.loginAvailable === true && !access.signedIn && (
    <button
      type="button"
      data-testid="teaser-sign-in"
      onClick={signIn}
      className={`${SEGMENT} mx-auto border border-emerald-600 bg-emerald-600 px-5 text-white hover:bg-emerald-500`}
    >
      {isEn ? "Sign in with Google" : "Google ile giriş yap"}
    </button>
  );
  return (
    <>
      {signInButton}
      {section === "reports" ? (
        <ReportsTeaser plan={access.member ? access.levelName : undefined} />
      ) : (
        <CourseTeaser plan={access.member ? access.levelName : undefined} />
      )}
    </>
  );
}

/** Ad, alt başlık, kısa tanım ve konu grubu başlıkları; başka hiçbir ders içeriği yoktur. */
function CourseTeaser({ plan }: { plan?: string }) {
  const { isEn } = useLanguage();
  const course = COURSE[isEn ? "EN" : "TR"];
  return (
    <section data-testid="course-teaser" className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-200">
          <Lock aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
          {course.title}
        </h1>
        <p className="text-sm font-semibold text-slate-300">{course.subtitle}</p>
        <p className="mt-2 text-sm text-slate-400">{course.intro}</p>
      </header>
      <ol className="list-decimal space-y-1 pl-6 text-sm text-slate-300">
        {course.topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ol>
      <div className="text-center">
        <p className="text-sm font-semibold text-emerald-300">
          {PAGE_PLAN.reports} · {isEn ? "Coming soon" : "Yakında"}
        </p>
        {plan && <p className="text-xs text-slate-400">{isEn ? `Your plan: ${plan}` : `Senin planın: ${plan}`}</p>}
      </div>
      <p className="text-center text-[11px] text-slate-400">{isEn ? "Not investment advice." : "Yatırım tavsiyesi değildir."}</p>
    </section>
  );
}
