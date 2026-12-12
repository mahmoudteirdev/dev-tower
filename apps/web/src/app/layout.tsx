import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });

export const metadata: Metadata = {
  title: "Dev Tower — Project, Vault & Database Control Center",
  description:
    "Unified Developer Control Tower for Project-to-DB topology, encrypted .env vault, S3/Google Drive backups, MCP server, and AI Copilot protected by mandatory Passkey + 2FA.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body className="min-h-screen">
        {children}
      </body>
    </html>
  );
}
