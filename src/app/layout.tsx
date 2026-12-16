import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Open_Sans } from "next/font/google";
import "./globals.css";

const openSans = Open_Sans({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-open-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Roman Imperium Cup X — Fantasy CS2 | ImperiumHLTV",
  description:
    "Plataforma oficial de Fantasy CS2 estilo HLTV para a Roman Imperium Cup X (Evento #9481, Vila Nova de Gaia). Motor de preços equilibrados, ligas privadas, pontuação ao vivo e painel de organização.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt" className={openSans.variable}>
      <body className="min-h-screen bg-[#1b1f23] text-[#d5d9dc] antialiased">
        {children}
      </body>
    </html>
  );
}
