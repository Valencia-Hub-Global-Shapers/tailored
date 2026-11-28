import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Onboarding } from './Onboarding';

export const metadata: Metadata = { robots: { index: false } };

export default function StartPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}
