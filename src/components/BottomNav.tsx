"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Matchs" },
  { href: "/teams", label: "Équipes" },
  { href: "/model", label: "Modèle" },
  { href: "/multi", label: "Multi" },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-xl border-t border-line bg-surface-1 pb-[env(safe-area-inset-bottom)]"
    >
      {items.map((i) => {
        const active = i.href === "/" ? path === "/" || path.startsWith("/matches") : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={`flex-1 py-3.5 text-center text-sm font-medium ${active ? "text-ink" : "text-mute"}`}
          >
            <span className={active ? "border-b-2 border-sa pb-1" : "pb-1"}>{i.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
