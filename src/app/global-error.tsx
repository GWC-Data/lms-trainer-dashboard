"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", margin: 0 }}>
        <div role="alert" style={{ textAlign: "center", padding: 24 }}>
          <p style={{ fontSize: 16, fontWeight: 600, color: "#142B49" }}>Something went wrong</p>
          <p style={{ fontSize: 13, color: "#64748B" }}>The dashboard hit an unexpected problem.</p>
          <button type="button" onClick={reset} style={{ marginTop: 12, padding: "8px 16px", borderRadius: 6, border: "1px solid #E5E7EB", background: "#fff", cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
