import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { MEMBER_LANG_SCRIPT } from "@/lib/member-lang";
import { MEMBER_PATHS, MEMBER_THEME_KEY } from "@/lib/member-theme";
import "./globals.css";
import "./vsf-chart-dark.css";
import "./light-theme.css";
import "./test-theme.css";
import "./member-mobile.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  themeColor: "#0C0F16",
};

export const metadata: Metadata = {
  title: "VSF Trade",
  description:
    "Crypto charts, scripts and a trading journal, built on price action and on-chain data.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/vsf-app-icon.svg?v=6", type: "image/svg+xml" },
      { url: "/vsf-logo-v4.ico?v=6", sizes: "any" },
      { url: "/icon.png?v=6", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/vsf-logo-v4.ico?v=6",
    apple: { url: "/apple-touch-icon.png?v=1", sizes: "180x180" },
  },
  // US-216: capable verilmezse Next varsayılan olarak açılış davranışını değiştiren metayı ekler
  appleWebApp: { capable: false, title: "VSF Trade" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} dark theme-noir h-full antialiased`}
      data-theme="dark"
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=${JSON.stringify(MEMBER_PATHS)}.indexOf(location.pathname)>-1,t=null;try{t=localStorage.getItem(m?'${MEMBER_THEME_KEY}':'vsftrade_theme');}catch(e){}if(m&&t!=='dark'&&t!=='classic-dark'&&t!=='test')t='light';var r=document.documentElement;if(t==='light'||t==='editorial'){r.classList.remove('dark','theme-noir','theme-test','theme-editorial');r.classList.add('theme-light');r.setAttribute('data-theme','light');}else if(t==='classic-dark'){r.classList.remove('theme-noir','theme-test','theme-light','theme-editorial');r.classList.add('dark');r.setAttribute('data-theme','classic-dark');}else{r.classList.remove('theme-light','theme-editorial','theme-test');r.classList.add('dark','theme-noir');r.setAttribute('data-theme','dark');}}catch(e){}})();`,
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: MEMBER_LANG_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[#0C0F16] text-white font-sans">
        {children}
      </body>
    </html>
  );
}
