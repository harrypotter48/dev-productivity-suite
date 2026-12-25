import type { Metadata } from "next";

import { env } from "../src/config/env";
import "./globals.css";

export const metadata: Metadata = {
  title: env.appName,
  description: "Generated with DevBooster",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
