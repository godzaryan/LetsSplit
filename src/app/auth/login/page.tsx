import { redirect } from 'next/navigation';

export default function LegacyEntry() {
  redirect('/auth/recover');
}
