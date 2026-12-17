import type { Metadata, Viewport } from "next";
import { Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/i18n/LanguageProvider";

const devanagariFont = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const latinFont = Plus_Jakarta_Sans({
  variable: "--font-latin",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "दुकान साथी — Dukan Saathi",
  description:
    "किराना और बेकरी की दुकान का आसान स्टॉक और उधार खाता — Kirana & Bakery Stock & Khata",
  applicationName: "Dukan Saathi",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "दुकान साथी",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: "#B45309",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="hi"
      className={`${devanagariFont.variable} ${latinFont.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#FFFBF5] text-[#1C1917] font-sans">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
