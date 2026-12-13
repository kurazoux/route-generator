import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "route-generator",
  description:
    "Студия планирования маршрутов: маршрут — редактируемый документ, а не результат одноразовой генерации.",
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
