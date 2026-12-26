import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { JuleAssistantWidget } from '@/components/JuleAssistantWidget';
import { AuthProvider } from '@/context/AuthContext';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Left2Serve — Hyperlocal Surplus Food Redistribution',
  description:
    'Verified surplus food logistics connecting restaurants, hotels, and caterers with NGOs, shelters, and volunteer drivers.',
  openGraph: {
    title: 'Left2Serve — Hyperlocal Surplus Food Redistribution',
    description:
      'Verified surplus food logistics connecting restaurants, hotels, and caterers with NGOs, shelters, and volunteer drivers.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${jakarta.variable} ${mono.variable}`}>
      <body
        className={`${jakarta.className} min-h-screen flex flex-col bg-stone-50 text-slate-900 antialiased`}
      >
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <JuleAssistantWidget />
        </AuthProvider>
      </body>
    </html>
  );
}
