"use client";

import Link from "next/link";
import { Suspense } from "react";

import { PlaybookChrome, PlaybookProvider } from "@/components/playbook-frame";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <PlaybookProvider>
      <div className="shell" data-ui="playbook-shell">
        <header className="appbar">
          <Link href="/" className="brand">
            सचिव <span>Companies Act, 2013</span>
          </Link>
          <span className="appbar-kicker">Playbook</span>
        </header>
        <Suspense fallback={<div className="playbook-chrome"><div className="playbook-stage">{children}</div></div>}>
          <PlaybookChrome>{children}</PlaybookChrome>
        </Suspense>
      </div>
    </PlaybookProvider>
  );
}
