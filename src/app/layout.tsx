import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Lobster, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { withBasePath } from "@/lib/basePath";
import { CafeStoreProvider } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { ToastProvider } from "@/components/ToastProvider";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const lobster = Lobster({
  variable: "--font-script",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Chumuk Cafe — POS & Billing PWA",
  description:
    "Installable cafe order management, WhatsApp billing, and Google Sheets sales PWA.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Chumuk Cafe",
  },
  icons: {
    icon: [
      {
        url: withBasePath("/icons/icon-192x192.png"),
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: withBasePath("/icons/icon-512x512.png"),
        sizes: "512x512",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: withBasePath("/icons/apple-touch-icon.png"),
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#590505",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable} ${lobster.variable} h-full antialiased`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){try{var k="chumuk_theme_mode_v1";var m=localStorage.getItem(k);var d=m==="dark";var r=document.documentElement;r.dataset.theme=d?"dark":"light";if(d){r.classList.add("dark");}var t=document.querySelector(\'meta[name="theme-color"]\');if(t)t.setAttribute("content",d?"#1C0808":"#590505");}catch(e){}})();',
          }}
        />
      </head>
      <body className="min-h-full bg-[#FBEADB] text-[#2D0A0A]">
        <ToastProvider>
          <CafeStoreProvider>
            <AppShell>{children}</AppShell>
          </CafeStoreProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
