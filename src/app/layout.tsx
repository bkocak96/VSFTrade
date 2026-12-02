import type { Metadata, Viewport } from "next";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./light-theme.css";
import "./test-theme.css";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  themeColor: "#06080D",
};

export const metadata: Metadata = {
  title: "VSF // Trade",
  description:
    "Modular trading terminal for Technical Analysis, Fundamental & On-Chain Data, Risk Management, and Price Action Class.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/vsf-logo-v2.ico", sizes: "any" },
      { url: "/icon.png?v=vsf4", type: "image/png", sizes: "512x512" },
      { url: "/vsftrade-logo.svg?v=vsf4", type: "image/svg+xml" },
    ],
    shortcut: "/vsf-logo-v2.ico",
    apple: "/icon.png?v=vsf4",
  },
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
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} dark theme-noir h-full antialiased`}
      data-theme="dark"
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('vsftrade_theme');var r=document.documentElement;if(t==='light'||t==='editorial'){r.classList.remove('dark','theme-noir','theme-test','theme-editorial');r.classList.add('theme-light');r.setAttribute('data-theme','light');}else if(t==='classic-dark'){r.classList.remove('theme-noir','theme-test','theme-light','theme-editorial');r.classList.add('dark');r.setAttribute('data-theme','classic-dark');}else{r.classList.remove('theme-light','theme-editorial','theme-test');r.classList.add('dark','theme-noir');r.setAttribute('data-theme','dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#04060B] text-slate-100 font-sans">
        {children}
      </body>
    </html>
  );
}
