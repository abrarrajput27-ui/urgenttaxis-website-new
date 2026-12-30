import openNextWorker from "./.open-next/worker.js";
import { runWithCloudflareRequestContext } from "./.open-next/cloudflare/init.js";
import { handler as middlewareHandler } from "./.open-next/middleware/handler.mjs";
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface Env {
  WACRM_WORKER?: Fetcher;
  [key: string]: unknown;
}

const WACRM_API_PREFIXES = [
  "/api/whatsapp",
  "/api/ai",
  "/api/account",
  "/api/automations",
  "/api/flows",
  "/api/quick-replies",
  "/api/contacts",
  "/api/invitations",
  "/api/v1",
];

function isWacrmApiPath(pathname: string): boolean {
  return WACRM_API_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

function isWacrmTargetPath(pathname: string): boolean {
  return (
    pathname === "/wacrm-app" ||
    pathname.startsWith("/wacrm-app/") ||
    isWacrmApiPath(pathname)
  );
}

function isWacrmPublicPath(pathname: string): boolean {
  return (
    pathname.startsWith("/wacrm-app/_next/") ||
    pathname.startsWith("/wacrm-app/api/whatsapp/webhook") ||
    pathname.startsWith("/api/whatsapp/webhook") ||
    pathname.startsWith("/wacrm-app/api/v1/") ||
    pathname.startsWith("/api/v1/")
  );
}

function buildWacrmRequest(
  request: Request,
  url: URL,
  bodyBuffer?: ArrayBuffer,
): Request {
  const targetUrl = new URL(request.url);
  if (isWacrmApiPath(url.pathname)) {
    targetUrl.pathname = `/wacrm-app${url.pathname}`;
  }
  const headers = new Headers(request.headers);
  headers.set("x-wacrm-proxied-by", "urgent-taxis-crm");
  return new Request(targetUrl.toString(), {
    method: request.method,
    headers,
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : bodyBuffer,
    redirect: "manual",
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: unknown): Promise<Response> {
    if (request.headers.get("x-wacrm-proxied-by") === "urgent-taxis-crm") {
      return new Response("Proxy loop detected", { status: 508 });
    }

    const url = new URL(request.url);
    const host = (request.headers.get("host") || url.hostname)
      .toLowerCase()
      .split(":")[0];

    if (
      host === "www.urgenttaxis.com" ||
      host === "urgenttaxis.in" ||
      host === "www.urgenttaxis.in"
    ) {
      const canonicalTarget = new URL(request.url);
      canonicalTarget.protocol = "https:";
      canonicalTarget.hostname = "urgenttaxis.com";
      canonicalTarget.port = "";
      return Response.redirect(canonicalTarget.toString(), 308);
    }

    if (isWacrmTargetPath(url.pathname) && env.WACRM_WORKER) {
      const bodyBuffer =
        request.method === "GET" || request.method === "HEAD"
          ? undefined
          : await request.clone().arrayBuffer();

      if (isWacrmPublicPath(url.pathname)) {
        return env.WACRM_WORKER.fetch(buildWacrmRequest(request, url, bodyBuffer));
      }

      // Enforce Urgent Taxis Admin Auth + RBAC via middleware before forwarding
      const reqOrResp: unknown = await runWithCloudflareRequestContext(
        request,
        env,
        ctx,
        () => middlewareHandler(request, env, ctx),
      );

      if (reqOrResp instanceof Response) {
        if (reqOrResp.headers.get("x-wacrm-forward") === "1") {
          return env.WACRM_WORKER.fetch(buildWacrmRequest(request, url, bodyBuffer));
        }
        return reqOrResp;
      }

      return env.WACRM_WORKER.fetch(buildWacrmRequest(request, url, bodyBuffer));
    }

    const resp = await openNextWorker.fetch(request, env, ctx);
    // Apply conditional noindex ONLY on *.vercel.app hosts or ?wpg_token= queries
    // (OpenNext ignores `has` matchers in next.config.mjs headers, which caused sitewide noindex!)
    if (host.endsWith(".vercel.app") || url.searchParams.has("wpg_token")) {
      const headers = new Headers(resp.headers);
      headers.set("X-Robots-Tag", "noindex, nofollow");
      return new Response(resp.body, {
        status: resp.status,
        statusText: resp.statusText,
        headers,
      });
    }
    return resp;
  },

  async scheduled(
    _event: unknown,
    env: Env,
    ctx: { waitUntil(p: Promise<unknown>): void },
  ): Promise<void> {
    const cronSecret = String(env.CRON_SECRET || "").trim();
    if (!cronSecret) return;
    ctx.waitUntil(
      fetch("https://urgenttaxis.com/api/admin/push/run-alarms", {
        method: "POST",
        headers: { "x-cron-secret": cronSecret },
      }).catch(() => undefined),
    );
  },
};
