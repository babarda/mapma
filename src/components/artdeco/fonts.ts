import { Josefin_Sans, Poiret_One, Spectral } from "next/font/google";

const title = Poiret_One({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--ad-title", display: "swap" });
const label = Josefin_Sans({ subsets: ["latin", "latin-ext"], variable: "--ad-label", display: "swap" });
const text = Spectral({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--ad-text",
  display: "swap",
});

export const artDecoFonts = `${title.variable} ${label.variable} ${text.variable}`;
