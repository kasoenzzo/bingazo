import { DurableObject } from "cloudflare:workers";
/* Servidor de salas de Bingazo. No guarda partidas: solo reenvía mensajes entre quien lleva el bombo y los invitados.
   Una sala por código de 4 letras. Se borra sola 12 horas después de la última vez que se abrió. */
const VIDA = 12 * 3600e3, AUSENTE = 8000, MAX_MSG = 60000, MAX_INV = 100;
// desde dónde se puede abrir una sala: la propia web y las apps de iPhone y Android
const APPS = ["capacitor://localhost", "https://localhost", "http://localhost", "null"];
const permitido = (o, host) => { if (!o || APPS.includes(o)) return true; try { return new URL(o).host === host; } catch (e) { return false; } };

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === "/api/hola") return Response.json({ bingazo: 1 }, { headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });
    const m = /^\/ws\/([A-Z]{4})$/.exec(u.pathname);
    if (!m) return new Response("No encontrado", { status: 404 });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Se esperaba un WebSocket", { status: 426 });
    if (!permitido(req.headers.get("Origin"), u.host)) return new Response("Origen no permitido", { status: 403 });
    return env.SALAS.get(env.SALAS.idFromName(m[1])).fetch(req);
  }
};

const manda = (ws, o) => { try { ws.send(JSON.stringify(o)); } catch (e) {} };

export class Sala extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.visto = 0; // última señal del anfitrión
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  anfitrion() { return this.ctx.getWebSockets("host")[0]; }
  invitados() { return this.ctx.getWebSockets("guest"); }
  async fetch(req) {
    const q = new URL(req.url).searchParams, [cli, ws] = Object.values(new WebSocketPair());
    const id = String(q.get("id") || "").slice(0, 40), gen = Math.max(0, q.get("gen") | 0);
    const no = (c, t) => { ws.accept(); ws.close(c, t); return new Response(null, { status: 101, webSocket: cli }); };
    if (!id) return no(4000, "sin id");
    if (q.get("rol") === "host") {
      const d = await this.ctx.storage.get("d"), otro = d && d.id !== id;
      if (otro) {
        if (gen < d.gen) return no(4010, "relevado");
        const fuera = !this.anfitrion() || Date.now() - this.visto > AUSENTE;
        if (!(gen === d.gen + 1 && fuera)) return no(4009, "ocupada");
      }
      await this.ctx.storage.put("d", { id, gen });
      await this.ctx.storage.setAlarm(Date.now() + VIDA);
      for (const v of this.ctx.getWebSockets("host")) try { v.close(otro ? 4010 : 4001, otro ? "relevado" : "repetida"); } catch (e) {}
      this.ctx.acceptWebSocket(ws, ["host"]);
      this.visto = Date.now();
      manda(ws, { t: "ok", ps: this.invitados().map(g => g.deserializeAttachment()).filter(Boolean) });
      for (const g of this.invitados()) manda(g, { t: "h", on: true, hay: true });
    } else {
      for (const v of this.ctx.getWebSockets("g:" + id)) try { v.close(4001, "repetida"); } catch (e) {}
      if (this.invitados().length >= MAX_INV) return no(4029, "llena");
      this.ctx.acceptWebSocket(ws, ["guest", "g:" + id]);
      ws.serializeAttachment({ id, p: {} });
      manda(ws, { t: "h", on: !!this.anfitrion(), hay: !!(await this.ctx.storage.get("d")) });
    }
    return new Response(null, { status: 101, webSocket: cli });
  }
  webSocketMessage(ws, txt) {
    if (typeof txt !== "string" || txt.length > MAX_MSG) return;
    let m; try { m = JSON.parse(txt); } catch (e) { return; }
    if (!m || typeof m !== "object") return;
    if (this.ctx.getTags(ws).includes("host")) {
      if (ws !== this.anfitrion()) return;
      this.visto = Date.now();
      if (m.t === "e" && typeof m.topic === "string") for (const g of this.invitados()) try { g.send(txt); } catch (e) {}
    } else if (m.t === "p" && m.p && typeof m.p === "object" && txt.length < 1500) {
      const a = ws.deserializeAttachment(), h = this.anfitrion();
      a.p = m.p; ws.serializeAttachment(a);
      if (h) manda(h, { t: "p", id: a.id, p: a.p });
    }
  }
  webSocketClose(ws) { this.adios(ws); }
  webSocketError(ws) { this.adios(ws); }
  adios(ws) {
    const vivos = t => this.ctx.getWebSockets(t).filter(x => x !== ws && x.readyState === 1);
    if (this.ctx.getTags(ws).includes("host")) {
      if (!vivos("host").length) for (const g of this.invitados()) manda(g, { t: "h", on: false, hay: true });
    } else {
      const a = ws.deserializeAttachment(), h = this.anfitrion();
      if (a && h && !vivos("g:" + a.id).length) manda(h, { t: "x", id: a.id });
    }
    try { ws.close(1000); } catch (e) {}
  }
  async alarm() {
    if (this.anfitrion()) { await this.ctx.storage.setAlarm(Date.now() + VIDA); return; }
    for (const g of this.invitados()) try { g.close(1000); } catch (e) {}
    await this.ctx.storage.deleteAll();
  }
}
