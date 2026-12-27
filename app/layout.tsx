import "./style.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/roboto";
import "@fontsource-variable/montserrat";
import "@fontsource-variable/open-sans";
import "@fontsource-variable/nunito";
import "@fontsource-variable/raleway";
import "@fontsource-variable/lora";
import "@fontsource-variable/merriweather";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/caveat";
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
} as const;
export const metadata = {
  title: "Folio | PDF Editor",
  icons: {
    icon: { url: "/folio.svg", type: "image/svg+xml", sizes: "any" },
    apple: "/folio-180.png",
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
