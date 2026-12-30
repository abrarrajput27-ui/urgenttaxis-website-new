import { getMetaCloudHealth, META_TEMPLATE_REGISTRY, type WaTemplateKey } from './meta-cloud-config';

export interface MetaSendTemplateInput {
  toPhone: string;
  templateKey: WaTemplateKey;
  bodyParams: string[];
  documentUrl?: string | null;
  documentFilename?: string | null;
  idempotencyKey: string;
}

export interface MetaSendResult {
  mode: 'meta_cloud_api' | 'manual_fallback';
  status: 'accepted' | 'manual_send_required' | 'failed';
  retryable: boolean;
  provider_message_id?: string;
  error_message?: string;
  template_name?: string;
}

function normalizeIndianE164(phone: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

/**
 * Server-side Meta WhatsApp Cloud API adapter.
 * HONEST STATUS RULE:
 * - Returns 'manual_send_required' whenever WHATSAPP_CLOUD_API_ENABLED !== 'true' or credentials are missing.
 * - Returns 'accepted' (NOT 'sent' or 'delivered'!) when Meta accepts the request; webhook updates final state.
 */
export async function sendMetaTemplateMessage(input: MetaSendTemplateInput): Promise<MetaSendResult> {
  const spec = META_TEMPLATE_REGISTRY.find((t) => t.key === input.templateKey);
  if (!spec) {
    return {
      mode: 'manual_fallback',
      status: 'failed',
      retryable: false,
      error_message: `Unknown template key: ${input.templateKey}`,
    };
  }

  const normalizedTo = normalizeIndianE164(input.toPhone);
  if (!normalizedTo) {
    return {
      mode: 'manual_fallback',
      status: 'failed',
      retryable: false,
      template_name: spec.metaName,
      error_message: 'Invalid recipient phone number.',
    };
  }

  const health = getMetaCloudHealth();
  if (!health.sending_enabled) {
    return {
      mode: 'manual_fallback',
      status: 'manual_send_required',
      retryable: false,
      template_name: spec.metaName,
      error_message: health.production_sending_hold
        ? 'Meta Cloud API sending is disabled (WHATSAPP_CLOUD_API_ENABLED !== "true"). Use manual WhatsApp fallback.'
        : `Missing server env: ${health.missing_env_names.join(', ')}`,
    };
  }

  const token = process.env.META_WHATSAPP_ACCESS_TOKEN!;
  const phoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID!;
  const endpoint = `https://graph.facebook.com/${health.api_version}/${phoneId}/messages`;

  const components: Array<Record<string, unknown>> = [];
  if (spec.hasDocumentHeader && input.documentUrl) {
    components.push({
      type: 'header',
      parameters: [
        {
          type: 'document',
          document: {
            link: input.documentUrl,
            filename: input.documentFilename || 'Urgent-Taxis-Invoice.pdf',
          },
        },
      ],
    });
  }
  if (input.bodyParams.length > 0) {
    components.push({
      type: 'body',
      parameters: input.bodyParams.map((text) => ({ type: 'text', text: String(text || '—') })),
    });
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedTo,
        type: 'template',
        template: {
          name: spec.metaName,
          language: { code: spec.language },
          components,
        },
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const retryable = res.status >= 500 || res.status === 429;
      return {
        mode: 'meta_cloud_api',
        status: 'failed',
        retryable,
        template_name: spec.metaName,
        error_message: json?.error?.message || `Meta API HTTP ${res.status}`,
      };
    }

    const msgId = json?.messages?.[0]?.id || undefined;
    return {
      mode: 'meta_cloud_api',
      status: 'accepted',
      retryable: false,
      template_name: spec.metaName,
      provider_message_id: msgId,
    };
  } catch (err: unknown) {
    return {
      mode: 'meta_cloud_api',
      status: 'failed',
      retryable: true,
      template_name: spec.metaName,
      error_message: err instanceof Error ? err.message : 'Network error calling Meta Cloud API',
    };
  }
}
