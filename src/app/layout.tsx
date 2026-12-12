import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme";
import { RegisterSW } from "@/components/RegisterSW";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Vintify · List smarter on Vinted, eBay and Depop", template: "%s · Vintify" },
  appleWebApp: { capable: true, title: "Vintify", statusBarStyle: "default" },
  description: "Snap a photo of any piece of clothing. Vintify identifies it, prices it from real listings, cleans up your photos, writes your listings and finds underpriced stock to flip.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafb" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1115" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}<RegisterSW /></body>
    </html>
  );
}
