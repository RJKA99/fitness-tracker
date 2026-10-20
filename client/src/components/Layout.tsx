import type { ReactNode } from 'react';
import { BottomNav } from './BottomNav';

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-md px-4 pb-20 pt-6">
      {children}
      <BottomNav />
    </div>
  );
}
