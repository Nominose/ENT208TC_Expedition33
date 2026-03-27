import "./globals.css";

export const metadata = {
  title: "ThesisEngine -港股 AI 投资备忘录",
  description:
    "AI-powered structured bull/bear case analysis for Hong Kong stocks. 港股结构化多空分析工具。",
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
