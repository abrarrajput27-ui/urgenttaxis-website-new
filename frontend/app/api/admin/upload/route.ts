import { NextRequest, NextResponse } from 'next/server';
import { requireAdminRoles } from '@/lib/auth/admin-rbac';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { randomBytes } from 'crypto';

const WRITE_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager', 'insurance', 'finance', 'billing_clerk'];
const READ_ROLES = ['super_admin', 'admin', 'fleet_manager', 'booking_manager', 'insurance', 'finance', 'dispatcher'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminRoles(READ_ROLES);
  if (!auth.ok) return auth.response;

  const storagePath = String(req.nextUrl.searchParams.get('path') || '').trim();
  if (!storagePath || !storagePath.startsWith('admin-uploads/') || storagePath.includes('..')) {
    return NextResponse.json({ success: false, message: 'Invalid storage path' }, { status: 400 });
  }

  try {
    const adminClient = supabaseAdmin();
    const { data, error } = await adminClient.storage
      .from('customer-documents')
      .createSignedUrl(storagePath, 60 * 60 * 24 * 365 * 5);
    if (error || !data?.signedUrl) {
      return NextResponse.json({ success: false, message: error?.message || 'File not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true, url: data.signedUrl, signedUrl: data.signedUrl });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, message: err instanceof Error ? err.message : 'Failed to sign URL' }, { status: 500 });
  }
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export async function POST(req: NextRequest) {
  const auth = await requireAdminRoles(WRITE_ROLES);
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const category = String(formData.get('category') || 'general').replace(/[^a-zA-Z0-9_-]/g, '');

    if (!file) {
      return NextResponse.json({ success: false, message: 'No file provided' }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ success: false, message: 'Selected file is empty' }, { status: 400 });
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ success: false, message: 'File exceeds 5MB limit' }, { status: 400 });
    }

    const nameExt = String(file.name || '').split('.').pop()?.toLowerCase() || '';
    const fileExt = MIME_TO_EXT[file.type] || (EXT_TO_MIME[nameExt] ? (nameExt === 'jpeg' ? 'jpg' : nameExt) : '');
    const contentType = MIME_TO_EXT[file.type] ? file.type : (EXT_TO_MIME[nameExt] || '');
    if (!fileExt || !contentType) {
      return NextResponse.json(
        { success: false, message: 'Invalid file type. Only JPG, PNG, WEBP, and PDF are allowed.' },
        { status: 400 }
      );
    }

    const adminClient = supabaseAdmin();
    const fileBytes = new Uint8Array(await file.arrayBuffer());
    const uniqueFileName = `${randomBytes(16).toString('hex')}.${fileExt}`;
    const storagePath = `admin-uploads/${category}/${uniqueFileName}`;

    const { error: uploadError } = await adminClient.storage
      .from('customer-documents')
      .upload(storagePath, fileBytes, {
        contentType,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { success: false, message: uploadError.message || 'Failed to upload file to storage' },
        { status: 500 }
      );
    }

    // 5-year signed URL so uploaded RC, Old Policy, Quote PDFs & Staff KYC stay viewable across all devices (never expire after 1 hour)
    const { data: signedData } = await adminClient.storage
      .from('customer-documents')
      .createSignedUrl(storagePath, 60 * 60 * 24 * 365 * 5);

    return NextResponse.json({
      success: true,
      storagePath,
      url: signedData?.signedUrl || '',
      signedUrl: signedData?.signedUrl || '',
      fileName: file.name,
      mimeType: contentType,
      sizeBytes: fileBytes.byteLength,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Upload failed';
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
