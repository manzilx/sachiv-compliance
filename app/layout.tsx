import type { Metadata, Viewport } from "next";

import { AppShell } from "@/components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sachiv — Statutory Compliance, Companies Act 2013",
  description:
    "AI corporate compliance for a Company Secretary: statutory calendar, applicability thresholds, meeting compliance, penalty exposure and secretarial drafting under the Companies Act, 2013."
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
