import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains" });

export const metadata: Metadata = {
  title: "Dev Tower — Project, Vault & Database Control Center",
  description:
    "Unified Developer Control Tower for Project-to-DB topology, encrypted .env vault, S3/Google Drive backups, MCP server, and AI Copilot protected by mandatory Passkey + 2FA.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] antialiased">
        {children}
      </body>
    </html>
  );
}
