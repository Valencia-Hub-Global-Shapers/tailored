'use client';

import { Header, TabBar } from './Header';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app has-tabbar">
      <Header />
      <main className="app-main">{children}</main>
      <TabBar />
    </div>
  );
}
