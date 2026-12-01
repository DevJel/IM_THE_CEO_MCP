const HANDLER_URL = "https://im-the-ceo-email-handler.imtheceomcp.workers.dev/ingest-mime";
const MAX_RAW_BYTES = 5_500_000;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/healthz") {
      return Response.json({ ok: true, worker: "im-the-ceo-email-bridge", target: "CEO Email Handler" }, {
        headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" }
      });
    }
    return new Response("Not found", { status: 404 });
  },

  async email(message, env) {
    if (!env.HANDLER || !env.INGRESS_TOKEN) {
      message.setReject("CEO intake is temporarily unavailable.");
      return;
    }
    if (message.rawSize > MAX_RAW_BYTES) {
      message.setReject("Message exceeds the CEO intake size limit.");
      return;
    }

    const token = typeof env.INGRESS_TOKEN.get === "function"
      ? await env.INGRESS_TOKEN.get()
      : env.INGRESS_TOKEN;
    if (!token) throw new Error("CEO ingress credential unavailable");

    const headers = new Headers({
      "authorization": "Bearer " + token,
      "content-type": "message/rfc822",
      "x-ceo-original-recipient": String(message.to || "ceo-test@jelvan.space"),
      "x-ceo-envelope-sender": String(message.from || "")
    });

    const response = await env.HANDLER.fetch(new Request(HANDLER_URL, {
      method: "POST",
      headers,
      body: message.raw,
      redirect: "error"
    }));

    if (response.status === 202) return;
    if (response.status >= 400 && response.status < 500) {
      message.setReject("CEO intake could not accept this message.");
      return;
    }
    throw new Error("CEO handler bridge failed with HTTP " + response.status);
  }
};
