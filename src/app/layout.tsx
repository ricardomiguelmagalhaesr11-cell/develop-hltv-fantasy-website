import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource/barlow-condensed/700.css";
import "flag-icons/css/flag-icons.min.css";
import "../components/power.css";

export const metadata: Metadata = {
  title: "ImperiumTV Fantasy — Roman Imperium Cup X",
  description:
    "Plataforma de Fantasy CS2 para a Roman Imperium Cup X (16 a 19 de dezembro de 2026, Vila Nova de Gaia). Monta a tua equipa de 5 jogadores, cria ligas privadas e acompanha a classificação.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body className="min-h-screen bg-[#1b1f23] text-[#d5d9dc] antialiased">
        {children}
      </body>
    </html>
  );
}
