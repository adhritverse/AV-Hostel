import { Suspense } from 'react';
import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import { Logo } from '../../../design-system/Logo';

export default function SignUpPage() {
  return (
    <main className="min-h-screen bg-white flex flex-col justify-between relative selection:bg-blue-100 selection:text-blue-900">
      {/* Top Navigation Band */}
      <header className="w-full border-b border-slate-200/80 px-6 py-4 flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-20">
        <Logo variant="dark" size="sm" />
        <Link
          href="/"
          className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-50 border border-transparent hover:border-slate-200/80"
        >
          <svg className="w-3.5 h-3.5 stroke-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Marketplace
        </Link>
      </header>

      {/* Hero & Center Card Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md mx-auto">
          {/* Subtle macOS Container Box */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.04)] p-6 sm:p-8 relative overflow-hidden">
            {/* Top Traffic Light Aesthetic Bar */}
            <div className="flex items-center justify-between pb-5 mb-5 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                <span className="w-2.5 h-2.5 rounded-full bg-slate-200" />
              </div>
              <span className="text-[11px] font-mono tracking-wider text-slate-400 uppercase font-medium">
                Create Account
              </span>
            </div>

            {/* Clerk SignUp Component with Clean Appearance */}
            <Suspense
              fallback={
                <div className="py-16 text-center space-y-3">
                  <div className="w-6 h-6 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin mx-auto" />
                  <p className="text-xs font-medium text-slate-500">Loading registration...</p>
                </div>
              }
            >
              <SignUp
                path="/sign-up"
                routing="path"
                signInUrl="/sign-in"
                fallbackRedirectUrl="/workspace"
                appearance={{
                  elements: {
                    rootBox: 'w-full',
                    card: 'shadow-none border-0 p-0 w-full bg-transparent',
                    headerTitle: 'text-slate-900 font-bold text-xl tracking-tight text-center',
                    headerSubtitle: 'text-slate-500 text-xs text-center mt-1',
                    socialButtonsBlockButton:
                      'w-full py-2.5 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-all flex items-center justify-center gap-2 shadow-2xs',
                    dividerRow: 'my-4',
                    dividerLine: 'bg-slate-200/80',
                    dividerText: 'text-[11px] font-medium text-slate-400 uppercase tracking-wider',
                    formFieldLabel: 'text-xs font-medium text-slate-700 mb-1',
                    formFieldInput:
                      'w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/10 transition-colors',
                    formButtonPrimary:
                      'w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs hover:shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-600/20 active:scale-[0.99]',
                    footerAction: 'mt-5 pt-4 border-t border-slate-100 flex items-center justify-center text-xs text-slate-500 gap-1',
                    footerActionText: 'text-xs text-slate-500',
                    footerActionLink: 'text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline',
                  },
                }}
              />
            </Suspense>
          </div>

          {/* Secure Trust Indicators below card */}
          <div className="mt-6 flex items-center justify-center gap-6 text-[11px] text-slate-400 font-medium">
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 stroke-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              Student & Hostels Network
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5">
              <svg className="w-3.5 h-3.5 stroke-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Encrypted Session
            </span>
          </div>
        </div>
      </div>

      {/* Minimal Pure White Footer */}
      <footer className="w-full border-t border-slate-200/80 py-4 px-6 text-center text-[11px] text-slate-400">
        © {new Date().getFullYear()} AV-Hostel. Authoritative student living & property operations.
      </footer>
    </main>
  );
}
