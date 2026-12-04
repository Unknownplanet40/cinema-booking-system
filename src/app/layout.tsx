import type { Metadata } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const sansFont = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600"],
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "CineView Cinema | Tickets, 3D Seat Preview & Box Office",
  description:
    "Interactive cinema ticketing with multi-branch schedules, 3D seat-view auditorium previews, and snack bar ordering.",
};

const themeInitScript = `
(function(){
  try {
    var stored = localStorage.getItem("color-scheme");
    var scheme = stored === "light" || stored === "dark" ? stored : "dark";
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", scheme);
    document.documentElement.dataset.theme = scheme;
  } catch (e) {
    document.documentElement.dataset.theme = "dark";
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${displayFont.variable} ${sansFont.variable} ${monoFont.variable}`}
    >
      <head>
        <meta name="color-scheme" content="dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        <AuthProvider>
          <Navbar />
          <main id="main-content" tabIndex={-1} className="flex-1">
            {children}
          </main>
          <footer className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-xs text-[var(--text-muted)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
              <p className="font-display font-semibold text-[var(--text)]">
                CineView Cinema
              </p>
              <p>Metro Manila, Cebu &amp; Davao | Prices in PHP</p>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
