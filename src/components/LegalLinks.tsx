/** US-174: sayfa altındaki gizlilik ve koşul bağlantıları. */
export function LegalLinks() {
  return (
    <p>
      <a href="/privacy" className="underline hover:text-slate-200">
        <span data-l="en" lang="en">Privacy</span>
        <span data-l="tr" lang="tr">Gizlilik</span>
      </a>
      {" · "}
      <a href="/terms" className="underline hover:text-slate-200">
        <span data-l="en" lang="en">Terms</span>
        <span data-l="tr" lang="tr">Kullanım Koşulları</span>
      </a>
    </p>
  );
}
