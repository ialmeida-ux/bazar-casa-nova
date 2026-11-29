import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

export default async (req, context) => {
  try {
    const store = getStore("bazar-analytics");
    const KEY = "visitas-v1";

    let stats = await store.get(KEY, { type: "json" });
    if (!stats || typeof stats !== "object") {
      stats = {
        total_acessos: 0,
        ips: {},
        visitantes: {}
      };
    }
    stats.ips = stats.ips && typeof stats.ips === "object" ? stats.ips : {};
    stats.visitantes = stats.visitantes && typeof stats.visitantes === "object" ? stats.visitantes : {};

    const rawIp =
      context.ip ||
      req.headers.get("x-nf-client-connection-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    let visitorId = null;
    if (req.method === "POST") {
      try {
        const body = await req.json();
        visitorId = body?.visitorId ? String(body.visitorId).slice(0, 64) : null;
      } catch {
        return Response.json({ erro: "Corpo da requisição inválido" }, { status: 400 });
      }

      stats.total_acessos = (Number(stats.total_acessos) || 0) + 1;

      if (rawIp) {
        const ipHash = createHash("sha256").update(rawIp).digest("hex");
        stats.ips[ipHash] = true;
      }
      if (visitorId) stats.visitantes[visitorId] = true;

      await store.setJSON(KEY, stats);
    }

    const payload = {
      contagem_total_acessos: stats.total_acessos || 0,
      ips_diferentes: Object.keys(stats.ips || {}).length,
      pessoas_unicas: Object.keys(stats.visitantes || {}).length
    };

    return Response.json(payload, {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate"
      }
    });
  } catch (err) {
    return Response.json(
      { erro: "Falha ao registrar visita" },
      { status: 500 }
    );
  }
};

export const config = {
  path: "/api/visitas"
};
