import type { Metadata } from "next";
import "./globals.css";
import { site } from "@/storefront/config";
import { Frame } from "@/storefront/Frame";
import { cards } from "@/storefront/model";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  verification: {
    google: "S247pV9rj4NrXLqqU0EscFlY73aGiRyO-bfPHkcgorM",
    yandex: "40b673b993338f11",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <head>
        <link
          rel="preload"
          href="/derived/oswald-ru.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/derived/inter-ru.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <noscript>
          <style>{".enhance{display:none!important}"}</style>
        </noscript>
      </head>
      <body>
        <Frame items={cards}>{children}</Frame>
      </body>
    </html>
  );
}
