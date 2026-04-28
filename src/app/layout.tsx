import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Maps Nearby",
  description: "Buscador visual de lugares cercanos con OpenStreetMap y servicios OSM.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
