import localFont from "next/font/local";

// The display face: the wordmark and headings. One self-hosted file (65 KB) with a weight axis
// (400 to 800) and a width axis (100% to 125%), so the wordmark can stretch.
//
// The file is Mona Sans (github.com/github/mona-sans, SIL Open Font License 1.1, see fonts/OFL.txt)
// cut down to Latin letters and to those two ranges. The licence reserves the name "Mona" for the
// unmodified font, so this cut-down file is named "Overreact Display".
export const display = localFont({
  src: "./fonts/OverreactDisplay.woff2",
  variable: "--font-wide",
  display: "swap",
  weight: "400 800",
  declarations: [{ prop: "font-stretch", value: "100% 125%" }],
  fallback: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
});
