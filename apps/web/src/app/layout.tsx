import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { PageSpeed } from "@/components/PageSpeed";
import { themeScript } from "@/lib/theme";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
// Only small bits of text use it, so it doesn't compete with the main font for the first load.
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", preload: false });

export const metadata: Metadata = {
  title: "Dev Tower",
  description: "See every project, the database it uses, its env values and its backups in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script adds a class before React starts.
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        {children}
        {process.env.VERCEL && <PageSpeed />}
      </body>
    </html>
  );
}
