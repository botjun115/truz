import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk" });
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-plex-mono",
});

const SITE_URL = "https://truz.dev";
const SITE_TITLE = "TRUZ（トゥルーズ）｜努力と挑戦を記録・共有するSNS";
const SITE_DESCRIPTION =
  "TRUZは、努力を記録するSNSです。加工なしで挑戦をSTARTからENDまで残し、日々の努力を共有できます。";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · TRUZ" },
  description: SITE_DESCRIPTION,
  applicationName: "TRUZ",
  alternates: {
    canonical: "https://truz.dev/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: "https://truz.dev/",
    type: "website",
    siteName: "TRUZ",
    locale: "ja_JP",
  },
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "TRUZ",
  alternateName: ["トゥルーズ", "TRUZ SNS", "トゥルーズ SNS"],
  url: `${SITE_URL}/`,
  description: SITE_DESCRIPTION,
  inLanguage: "ja",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0b0b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ja"
      suppressHydrationWarning
      className={`${inter.variable} ${spaceGrotesk.variable} ${plexMono.variable}`}
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
