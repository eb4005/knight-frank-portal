import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

// Brand fonts from the Capital Access spec: Inter for text, Source Serif 4
// (regular weight) for headings and large figures.
const sans = Inter({
  variable: "--font-brand-sans",
  subsets: ["latin"],
});

const serif = Source_Serif_4({
  variable: "--font-brand-serif",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "Knight Frank | Capital Access",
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
