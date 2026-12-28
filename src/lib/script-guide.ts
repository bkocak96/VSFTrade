/** Help texts of the chart script "?" panel. Replace the example with your own scripts. */
export const SCRIPT_GUIDE_URL = "https://vsftrade.com/scripts/";

export interface ScriptGuide {
  slug: string;
  name: string;
  /** Matches the script title */
  match: RegExp;
  pro?: boolean;
  tr: [string, string, string];
  en: [string, string, string];
}

export const SCRIPT_GUIDES: ScriptGuide[] = [
  {
    slug: "example",
    name: "Example Script",
    match: /example/i,
    tr: ["Ne gösterdiğini yazın.", "Nasıl okunacağını yazın.", "Ne zaman yanılttığını yazın."],
    en: ["Describe what it shows.", "Describe how to read it.", "Describe when it misleads."],
  },
];

export function scriptRank(title: string): number {
  const index = SCRIPT_GUIDES.findIndex((g) => g.match.test(title));
  return index === -1 ? SCRIPT_GUIDES.length : index;
}

export function byScriptOrder(a: { title: string }, b: { title: string }): number {
  return scriptRank(a.title) - scriptRank(b.title);
}
