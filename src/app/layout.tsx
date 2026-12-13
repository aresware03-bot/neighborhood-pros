import type { Metadata } from "next";
import "./globals.css";
import SiteNav from "@/components/site-nav";
import SiteFooter from "@/components/site-footer";

export const metadata: Metadata = {
  title: {
    default: "Neighborhood Pros — Your Neighborhood. Our Help.",
    template: "%s | Neighborhood Pros",
  },
  description:
    "Local neighborhood help: leaf and yard cleanup, car washing, sweeping, trash bin cleaning, and small outdoor odd jobs. Request a free estimate.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased flex min-h-screen flex-col">
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <SiteNav />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
