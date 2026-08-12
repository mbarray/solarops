import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ClientProviders } from "@/components/i18n/ClientProviders";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";
import { getServerLocale } from "@/lib/i18n/server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "https://solarops-iota.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "SolarOps",
  title: {
    default: "SolarOps — Solar Station Supervision",
    template: "%s · SolarOps",
  },
  description:
    "Monitor solar stations, manage alerts, schedule maintenance, and assign technician tasks.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SolarOps",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    siteName: "SolarOps · Albarray Consulting",
    title: "SolarOps — Solar Station Supervision",
    description:
      "Monitor solar stations, manage alerts, schedule maintenance, and assign technician tasks.",
    url: "/",
    images: [
      {
        url: "/og/albarray-share.png",
        width: 512,
        height: 512,
        alt: "Albarray Consulting",
      },
      {
        url: "/og/solarops-og.png",
        width: 1200,
        height: 630,
        alt: "Albarray Consulting — SolarOps",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "SolarOps — Solar Station Supervision",
    description:
      "Monitor solar stations, manage alerts, schedule maintenance, and assign technician tasks.",
    images: ["/og/albarray-share.png"],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
    { media: "(prefers-color-scheme: light)", color: "#020617" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getServerLocale();
  // Hydrate durable stations/users (Blob) into this instance before RSC reads.
  // Never fail the whole shell (incl. /login) if Blob is blocked/unavailable.
  try {
    await ensureDirectoryLoaded();
  } catch (error) {
    console.error("ensureDirectoryLoaded failed in root layout", error);
  }

  return (
    <html
      lang={locale}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <ClientProviders initialLocale={locale}>{children}</ClientProviders>
      </body>
    </html>
  );
}
