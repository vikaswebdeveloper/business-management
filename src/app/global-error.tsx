"use client";

import { THEME_SCRIPT } from "@/lib/theme-script";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry?: () => void }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#f6f5fb",
          color: "#1c1b3a",
        }}
      >
        <div
          style={{
            maxWidth: 420,
            padding: 24,
            borderRadius: 16,
            border: "1px solid #e4e2f2",
            background: "#fff",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: 20, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#6b6a85", fontSize: 14 }}>
            The app could not be loaded. Your data is safe - nothing was changed.
          </p>
          {error.digest && <p style={{ fontFamily: "monospace", fontSize: 12, color: "#6b6a85" }}>Ref: {error.digest}</p>}
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
            <button
              onClick={() => retry?.()}
              style={{ padding: "8px 14px", borderRadius: 8, border: 0, color: "#fff", background: "#4f46e5", cursor: "pointer" }}
            >
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #e4e2f2", color: "inherit", textDecoration: "none" }}>
              Go home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
