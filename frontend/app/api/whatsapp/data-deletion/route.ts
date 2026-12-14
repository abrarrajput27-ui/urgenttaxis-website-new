import { NextRequest, NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    endpoint: '/api/whatsapp/data-deletion',
    instructionsUrl: 'https://urgenttaxis.com/data-deletion',
  });
}

export async function POST(req: NextRequest) {
  const wacrmUrl = process.env.WACRM_INTERNAL_URL?.trim();
  if (!wacrmUrl) {
    return NextResponse.json(
      { success: false, message: 'WACRM_INTERNAL_URL is not configured' },
      { status: 503 }
    );
  }

  try {
    const bodyText = await req.text();
    const contentType = req.headers.get('content-type') || 'application/x-www-form-urlencoded';
    const upstream = await fetch(`${wacrmUrl.replace(/\/$/, '')}/wacrm-app/api/whatsapp/data-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: bodyText,
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  } catch {
    return NextResponse.json({ success: false, message: 'Failed to reach WACRM data-deletion callback' }, { status: 502 });
  }
}
