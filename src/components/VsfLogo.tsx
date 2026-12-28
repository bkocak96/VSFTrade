/**
 * US-185: tek ortak logo. Oranlar tanıtım sayfasıyla aynıdır (landing/styles.css `.brand`):
 * amblem 0.8em, boşluk 0.3333em; boyut yalnızca yazı boyutuyla değişir.
 */
export function VsfLogo({ className = "", textClassName = "" }: { className?: string; textClassName?: string }) {
  return (
    <span
      data-vsf="logo"
      className={`inline-flex items-center gap-[0.3333em] whitespace-nowrap font-extrabold leading-none tracking-[-0.028em] text-white ${className}`}
    >
      <svg
        viewBox="66 107 380 298"
        aria-hidden="true"
        focusable="false"
        className="h-[0.8em] w-auto shrink-0 fill-[#1ECB85] stroke-[#1ECB85] stroke-[5px] [stroke-linejoin:round]"
      >
        <polygon points="225.2,112 315.2,112 276.8,183.6 172.2,210.8" />
        <polygon points="156,241 260.6,213.8 209.5,309.1 105,336.3" />
        <polygon points="88.8,366.5 193.3,339.3 160.8,400 70.8,400" />
        <polygon points="351.2,112 441.2,112 356,271 251.4,298.2" />
        <polygon points="235.2,328.4 339.8,301.2 286.8,400 196.8,400" />
      </svg>
      <span className={textClassName}>VSF Trade</span>
    </span>
  );
}
