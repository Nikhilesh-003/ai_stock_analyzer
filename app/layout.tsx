import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'StockSense — AI Stock Analysis',
  description: 'Analyze stocks with AI-powered insights, support/resistance zones, and buy/sell recommendations.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <nav className="sticky top-0 z-50 border-b border-border bg-bg/80 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
            <a href="/" className="flex items-center gap-2 font-semibold text-lg">
              <span className="w-7 h-7 bg-accent rounded-lg flex items-center justify-center text-bg text-sm font-bold">S</span>
              <span className="text-white">Stock<span className="text-accent">Sense</span></span>
            </a>
            <span className="text-xs text-muted hidden sm:block">Powered by Yahoo Finance + Claude AI</span>
          </div>
        </nav>
        <main className="max-w-7xl mx-auto px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
