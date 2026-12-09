import type { Metadata, Viewport } from "next";
import { HIGHLIGHT_COLOR_SCRIPT } from "@/lib/design/highlight-color";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lectern",
  description: "Read the classics, sentence by sentence.",
  applicationName: "Lectern",
  appleWebApp: { capable: true, title: "Lectern", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // 저장된 하이라이트 색을 그리기 전에 html style에 넣으므로 hydration 경고를 끈다
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HIGHLIGHT_COLOR_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
