import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { provider } from "@/lib/data";

export const metadata: Metadata = {
  title: "RushStat — analyse & prédiction Counter-Strike",
  description: "Statistiques, graphiques et prédictions de matchs Counter-Strike.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1114",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="mx-auto flex min-h-full max-w-xl flex-col">
        {provider.isDemo && (
          <div className="bg-surface-2 px-4 py-1.5 text-center text-xs text-mute">
            {provider.label} — aucune équipe ni aucun résultat n&apos;est réel
          </div>
        )}
        <main className="flex-1 px-4 pb-24 pt-4">{children}</main>
        <Suspense fallback={null}>
          <BottomNav />
        </Suspense>
      </body>
    </html>
  );
}
