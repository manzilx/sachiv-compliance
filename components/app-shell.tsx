"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Portfolio" },
  { href: "/reference", label: "Reference" }
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="shell">
      <header className="appbar">
        <Link href="/" className="brand">
          सचिव <span>STATUTORY COMPLIANCE · COMPANIES ACT, 2013</span>
        </Link>
        <nav className="appnav">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} data-active={item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
