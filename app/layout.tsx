import "./style.css";
import "@fontsource-variable/inter";
export const metadata = { title: "Folio | PDF Editor" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
