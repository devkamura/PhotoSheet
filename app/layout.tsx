import type { Metadata } from "next";
import { Noto_Sans } from "next/font/google";
import "./globals.css";

// Noto Sansフォントの設定
// 注意: next/font/googleのNoto SansはCJK(日本語)グリフを含まないため、
// 日本語の表示はglobals.cssのfont-familyフォールバック（游ゴシック等）に依存する
const notoSans = Noto_Sans({
  variable: "--font-noto-sans",
  subsets: ["latin"],
});

// ページのメタデータ設定
export const metadata: Metadata = {
  title: "PhotSheet",
  description: "PhotSheet",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${notoSans.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
