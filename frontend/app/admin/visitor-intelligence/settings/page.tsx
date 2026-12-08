import { redirect } from 'next/navigation';

export default function RecoverySettingsRedirectPage() {
  redirect('/admin/visitor-intelligence/reports');
}
