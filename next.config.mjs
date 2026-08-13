/** @type {import('next').NextConfig} */
const nextConfig = {
  /**
   * `next build` and `next dev` must not share a directory. A build wipes `.next/static/`,
   * deleting the dev server's `main-app.js` and `polyfills.js`; the dev server's webpack
   * cache then still believes those assets are emitted and never rewrites them, so the page
   * requests a 404 chunk, React never hydrates, and the whole UI silently goes dead.
   * The build scripts set NEXT_DIST_DIR=.next-build so the two can run side by side.
   */
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["better-sqlite3", "pdf-parse"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" }
        ]
      }
    ];
  }
};

export default nextConfig;
