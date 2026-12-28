interface PagesEnv {
  MEMBER_API_ORIGIN?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: PagesEnv;
  params: { path?: string | string[] };
}

/**
 * Cloudflare Pages Function reverse proxy for /api/* -> MEMBER_API_ORIGIN/*.
 * Allows SameSite=Lax HttpOnly refresh cookies to work seamlessly even on *.pages.dev
 * before a custom domain is configured.
 */
export async function onRequest(context: PagesFunctionContext): Promise<Response> {
  const origin = context.env.MEMBER_API_ORIGIN?.replace(/\/+$/, "");
  if (!origin) {
    return new Response(
      JSON.stringify({
        error: {
          code: "PROXY_NOT_CONFIGURED",
          message: "MEMBER_API_ORIGIN environment variable is not set on Cloudflare Pages.",
          request_id: "cf_proxy",
        },
      }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  }

  const incomingUrl = new URL(context.request.url);
  const rawPath = context.params.path;
  const subPath = Array.isArray(rawPath) ? rawPath.join("/") : rawPath ?? "";
  const targetUrl = `${origin}/${subPath}${incomingUrl.search}`;

  const headers = new Headers(context.request.headers);
  headers.delete("host");
  if (!headers.has("X-Source-Service")) {
    headers.set("X-Source-Service", "member-web-mvp");
  }

  const init: RequestInit = {
    method: context.request.method,
    headers,
    redirect: "manual",
  };
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    init.body = context.request.body;
  }

  const upstream = await fetch(targetUrl, init);
  const respHeaders = new Headers(upstream.headers);

  // Rewrite cookie path if backend set Path=/v1/auth so browser attaches it to /api/v1/auth.
  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    respHeaders.delete("set-cookie");
    for (const raw of setCookies) {
      respHeaders.append(
        "set-cookie",
        raw.replace(/Path=\/v1\/auth/gi, "Path=/api/v1/auth"),
      );
    }
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}
