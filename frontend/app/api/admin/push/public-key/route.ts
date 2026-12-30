import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  if (!publicKey) {
    return NextResponse.json(
      { success: false, message: 'VAPID_PUBLIC_KEY not configured' },
      { status: 503 }
    );
  }
  return NextResponse.json({ success: true, publicKey });
}
