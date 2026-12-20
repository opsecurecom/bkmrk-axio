import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./styles.css";
export const metadata = {
  title: "PULSE — Every signal. One feed.",
  description:
    "Track influential accounts, discover emerging tokens and follow market conversations from one lightweight dashboard.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable + " " + GeistMono.variable}>
      <body>{children}</body>
    </html>
  );
}
