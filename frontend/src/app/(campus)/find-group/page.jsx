'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Planner } from '@/components/rides/Booking';
function Selection() {
  const params = useSearchParams();
  return <Planner create={params.get('mode') === 'create'} />;
}
export default function Page() {
  return <Suspense fallback={<p>Loading KIIT pickups…</p>}><Selection /></Suspense>;
}
