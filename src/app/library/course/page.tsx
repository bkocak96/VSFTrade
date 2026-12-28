import { redirect } from "next/navigation";

/** US-248: eski adres. Kapı arkasında yönlendirmeyi gate.js yapar; bu, doğrudan :3000 içindir. */
export default function OldCoursePage() {
  redirect("/course");
}
