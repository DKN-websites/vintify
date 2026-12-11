import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Vintify · List smarter on Vinted, eBay and Depop", template: "%s · Vintify" },
  description: "Snap a photo of any piece of clothing. Vintify identifies it, prices it from real listings, cleans up your photos, writes your listings and finds underpriced stock to flip.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
