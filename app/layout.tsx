import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "אדם — לוח בקרה",
  description: "לוח בקרה לניהול אדם",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="he" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
