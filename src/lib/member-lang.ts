import { MEMBER_PATHS } from "@/lib/member-theme";

/** US-183: üye sayfalarında kullanıcının kendi dil seçimi. */
export const MEMBER_LANG_KEY = "vsf_lang";
/** US-183: tanıtım sayfasından `?lang=` ile taşınan seçim; kendi seçimin önüne geçmez. */
export const MEMBER_LANG_LINK_KEY = "vsf_lang_link";

/**
 * İlk boyamadan önce çalışır: kendi seçim, taşınan seçim, tarayıcı dili, EN sırasıyla
 * `<html lang data-lang>` yazar ve adresteki `lang` parametresini temizler. Yalnızca üye yolları.
 */
export const MEMBER_LANG_SCRIPT = `(function(){if(${JSON.stringify(MEMBER_PATHS)}.indexOf(location.pathname)<0)return;var u=new URL(location.href),q=u.searchParams.get('lang'),l='';var ok=function(v){return v==='tr'||v==='en'};if(u.searchParams.has('lang')){u.searchParams.delete('lang');try{history.replaceState(history.state,'',u.pathname+u.search+u.hash)}catch(e){}}try{if(ok(q))localStorage.setItem('${MEMBER_LANG_LINK_KEY}',q);var own=localStorage.getItem('${MEMBER_LANG_KEY}'),link=localStorage.getItem('${MEMBER_LANG_LINK_KEY}');l=ok(own)?own:ok(link)?link:''}catch(e){}if(!l)l=ok(q)?q:/^tr\\b/i.test((navigator.languages&&navigator.languages[0])||navigator.language||'')?'tr':'en';var d=document.documentElement;d.lang=l;d.setAttribute('data-lang',l)})();`;

/** US-186: kapının "Türkçe / English" biçimindeki hata iletisinden seçili dili alır. */
export function localizeError(message: string): string {
  const parts = message.split(" / ");
  if (parts.length !== 2) return message;
  return parts[document.documentElement.getAttribute("data-lang") === "tr" ? 0 : 1];
}
