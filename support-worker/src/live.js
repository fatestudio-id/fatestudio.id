// Kabar langsung ke halaman /admin yang sedang terbuka: satu Durable Object ("admin") memegang
// WebSocket semua tab admin (Hibernation API, jadi tidak ditagih selama diam) dan menyiarkan
// kabar tiket baru / pesan baru yang dikirim Worker lewat publish().
// Class ditulis tanpa import "cloudflare:workers" agar tetap bisa diuji di Node.

export class SupportLive {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    // ping dari halaman dijawab runtime tanpa membangunkan objek
    if (typeof WebSocketRequestResponsePair === "function") ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/notify" && request.method === "POST") {
      const msg = await request.text();
      let sent = 0;
      for (const ws of this.ctx.getWebSockets()) {
        try { ws.send(msg); sent++; } catch {}
      }
      return Response.json({ sent });
    }
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  // halaman hanya mengirim "ping" (dijawab otomatis); pesan lain diabaikan
  webSocketMessage() {}

  webSocketClose(ws, code, reason) {
    try { ws.close(code, reason); } catch {}
  }

  webSocketError() {}
}

const stub = (env) => env.LIVE.get(env.LIVE.idFromName("admin"));

/** Teruskan WebSocket dari /admin/api/live ke Durable Object (pemanggil sudah memeriksa admin). */
export function connectLive(request, env) {
  if (!env.LIVE) return new Response("Live tidak aktif", { status: 503 });
  return stub(env).fetch(request);
}

/**
 * Siarkan kabar ke tab admin yang terbuka. Tidak pernah melempar galat: kabar langsung hanya
 * pelengkap, tiket tetap tersimpan dan halaman mengecek ulang saat dibuka kembali.
 * event: { type: "ticket", id, kind: "new" | "reply", source: "email" | "form", from, subject }
 */
export async function publish(env, event) {
  if (!env.LIVE) return;
  try {
    await stub(env).fetch("https://live/notify", { method: "POST", body: JSON.stringify(event) });
  } catch (e) {
    console.error("live publish failed", e?.message || e);
  }
}
