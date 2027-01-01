import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Sourcepath · Runtime inspector",
  description: "Local runtime code inspector scaffold",
};
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
