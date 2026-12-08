import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { StaleBanner } from './StaleBanner';
import { AnalysisOverlay } from '../ui/AnalysisOverlay';

export function AppLayout() {
  const [navOpen, setNavOpen] = useState(false);
  return (
    <div className="min-h-screen bg-canvas">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <div className="lg:pl-64">
        <Header onMenu={() => setNavOpen(true)} />
        <StaleBanner />
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto max-w-[1400px] px-4 pb-6 text-[11px] text-slate-400 sm:px-6">
          SupplyGuard AI · Demonstration prototype · All inventory, supplier, delivery and air raid alert information is simulated.
        </footer>
      </div>
      <AnalysisOverlay />
    </div>
  );
}
