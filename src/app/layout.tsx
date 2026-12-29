import localFont from "next/font/local";
import type { Metadata, Viewport } from "next";
import { origin, siteDescription } from "@/lib/seo";
import Script from "next/script";
import "./globals.css";
import GlobalLoader from "@/components/ui/GlobalLoader";
import Footer from "@/components/ui/Footer";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ece6ff",
};

const geist = localFont({
  src: "../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
  variable: "--geist",
  weight: "100 900",
});

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  applicationName: "LetsSplit",
  title: { default: "LetsSplit", template: "%s | LetsSplit" },
  description: siteDescription,
  icons: {
    icon: [
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/letssplit.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: {
    "google-adsense-account": "ca-pub-7359217244297308",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={geist.variable}>
      <head>
        <Script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7359217244297308"
          crossOrigin="anonymous"
          strategy="lazyOnload"
        />
      </head>
      <body>
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
          <GlobalLoader>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {children}
            </div>
            <Footer />
          </GlobalLoader>
        </div>
      </body>
    </html>
  );
}
