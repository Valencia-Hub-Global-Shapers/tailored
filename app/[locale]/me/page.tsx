import type { Metadata } from 'next';
import { Me } from './Me';

export const metadata: Metadata = { robots: { index: false } };

export default function MePage() {
  return <Me />;
}
