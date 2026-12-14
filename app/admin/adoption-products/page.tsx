import type { Metadata } from 'next';
import PageTemplate from '@/packages/components/base/PageTemplate';
import TossProductManager from './TossProductManager';

export const metadata: Metadata = { title: '입양 추천템 관리', robots: { index: false, follow: false } };

export default function AdoptionProductAdminPage() {
  return <main className="page-container-full"><PageTemplate><TossProductManager /></PageTemplate></main>;
}
