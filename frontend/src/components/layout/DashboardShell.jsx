'use client';

import DashboardSidebar from '@/components/layout/DashboardSidebar';
import Topbar from '@/components/ui/Topbar';
import WelcomeTour from '@/components/onboarding/WelcomeTour';

export default function DashboardShell({ children }) {
  return (
    <div className="relative flex h-[100dvh] w-full bg-background overflow-hidden overscroll-none">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <DashboardSidebar />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topbar />

        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </div>

      <WelcomeTour />
    </div>
  );
}
