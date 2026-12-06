import type { Metadata, Viewport } from "next";
import { siteMetadata, viewport as siteViewport } from "@/lib/seo";
import { display } from "./fonts";
import "./globals.css";

export const metadata: Metadata = siteMetadata();
export const viewport: Viewport = siteViewport;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={display.variable}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
