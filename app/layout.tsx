import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

// Brand fonts: closest free equivalents until Knight Frank's brand guide arrives.
// Swap these two imports to change typography across the whole app.
const sans = Inter({
  variable: "--font-brand-sans",
  subsets: ["latin"],
});

const serif = Source_Serif_4({
  variable: "--font-brand-serif",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Knight Frank | Global Investment Portal",
  description:
    "Private portal for Knight Frank clients to discover commercial real estate investment opportunities worldwide.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
