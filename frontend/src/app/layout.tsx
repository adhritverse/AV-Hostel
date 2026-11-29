import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { WorkspaceProvider } from '../context/WorkspaceContext';
import { APP_NAME } from '../config/site';
import './globals.css';

export const metadata: Metadata = {
  title: `${APP_NAME} — Verified Student Living & Properties`,
  description: `${APP_NAME} — Curated accommodations, bed-level reservations, verified payments, and unified operations.`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      publishableKey={
        process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ||
        'pk_test_Y2xlcmsuZXhhbXBsZS5jb20k'
      }
      signInUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || '/sign-in'}
      signUpUrl={process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || '/sign-up'}
      appearance={{
        variables: {
          colorPrimary: '#2563EB',
          borderRadius: '0.5rem',
          fontFamily: 'inherit',
        },
        elements: {
          footer: 'hidden',
          footerAction: 'hidden',
          card: 'rounded-xl shadow-none border-0 bg-transparent',
          formButtonPrimary: 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium rounded-lg',
          headerTitle: 'text-[#102A43] font-semibold text-xl tracking-tight',
          headerSubtitle: 'text-[#64748B] text-xs font-normal',
          socialButtonsBlockButton: 'rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] font-medium text-xs',
          footerActionLink: 'text-[#2563EB] hover:text-[#1D4ED8] font-medium',
        },
      }}
    >
      <html
        lang="en"
        className="h-full antialiased"
      >
        <body className="min-h-full flex flex-col bg-white text-[#172B4D]">
          <WorkspaceProvider>{children}</WorkspaceProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
