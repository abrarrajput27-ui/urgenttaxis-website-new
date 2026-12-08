import { redirect } from 'next/navigation';

export default async function VisitorProfileAliasPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/admin/visitor-intelligence/sessions/${id}`);
}
