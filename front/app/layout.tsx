import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "route-generator",
  description:
    "Генератор маршрутов по настроению: скажи, чего хочется, — получи маршрут под себя.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>): ReactNode {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
