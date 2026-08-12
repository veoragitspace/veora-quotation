import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Veora Quotation",
    template: "%s · Veora Quotation",
  },
  description:
    "Costing and quotation software for furniture and interior workshops — rate master, per-unit pricing, overhead allocation and margin tracking.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#faf4f2",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body className="min-h-screen antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
