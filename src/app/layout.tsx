import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Market Management System — Inventory, Orders & Delivery",
  description:
    "Role-based mini market management system: shop owner inventory and reporting, customer catalog and checkout, delivery company pickup and cash collection. Includes the full C# Windows Forms source and setup guide.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600&family=Archivo+Black&family=JetBrains+Mono:wght@400;500;700&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="grain-fixed antialiased">{children}</body>
    </html>
  );
}
