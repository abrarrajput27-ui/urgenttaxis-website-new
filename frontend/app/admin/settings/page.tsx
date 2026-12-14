import { supabaseServer } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import SettingsClient from './SettingsClient';

export default async function AdminSettingsPage() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/admin/login');

  const { data: profile } = await supabase.from('user_profiles').select('full_name').eq('id', user.id).single();
  const currentUser = {
    email: user.email,
    fullName: profile?.full_name || user.email?.split('@')[0],
    roles: ['admin'],
  };

  const { data: settings } = await supabase.from('system_settings').select('*').order('setting_key');

  return (
    <AdminShell user={currentUser}>
      <SettingsClient initialSettings={settings || []} />
    </AdminShell>
  );
}
