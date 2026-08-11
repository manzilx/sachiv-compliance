"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Portfolio", match: (p: string) => p === "/" || p.startsWith("/companies") },
  { href: "/reference", label: "Reference", match: (p: string) => p.startsWith("/reference") }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="shell">
      <header className="appbar">
        <Link href="/" className="brand" aria-label="Sachiv home">
          <span className="brand-mark" aria-hidden>
            स
          </span>
          <span className="brand-text">
            <span className="brand-name">Sachiv</span>
            <span className="brand-tag">Companies Act · 2013</span>
          </span>
        </Link>
        <nav className="appnav" aria-label="Primary">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} data-active={item.match(pathname)}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
