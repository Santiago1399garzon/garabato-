// Conexión directa entre navegadores (WebRTC). PeerJS solo presenta a los jugadores; el juego viaja entre ellos.
const Red = {
  id: c => "garabato-sala-" + c.toLowerCase(),
  envolver(c) {
    const r = { enviar: m => { if (c.open) try { c.send(m); } catch (e) { } }, cerrar: () => c.close(), alMensaje: null, alCerrar: null };
    let fin = false; const cerrar = () => { if (!fin) { fin = true; r.alCerrar && r.alCerrar(); } };
    c.on("data", d => r.alMensaje && r.alMensaje(d)); c.on("close", cerrar); c.on("error", cerrar);
    c.on("iceStateChanged", s => { if (s === "failed" || s === "closed") cerrar(); });
    return r;
  },
  crear(codigo, alEntrar) {
    return new Promise((ok, mal) => {
      if (!window.Peer) return mal(new Error("red"));
      const p = new Peer(Red.id(codigo)); let abierto = false;
      p.on("open", () => { abierto = true; ok({ cerrar: () => p.destroy() }); });
      p.on("connection", c => { const r = Red.envolver(c); c.on("open", () => alEntrar(r)); });
      p.on("disconnected", () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
      p.on("error", e => { if (!abierto) { p.destroy(); mal(new Error(e.type === "unavailable-id" ? "ocupado" : "red")); } });
    });
  },
  unir(codigo) {
    return new Promise((ok, mal) => {
      if (!window.Peer) return mal(new Error("red"));
      const p = new Peer(); let listo = false;
      const falla = x => { if (!listo) { listo = true; clearTimeout(t); p.destroy(); mal(new Error(x)); } };
      const t = setTimeout(() => falla("red"), 15000);
      p.on("open", () => {
        const c = p.connect(Red.id(codigo), { reliable: true }), r = Red.envolver(c);
        c.on("open", () => { if (listo) return; listo = true; clearTimeout(t); const q = r.cerrar; r.cerrar = () => { q(); p.destroy(); }; ok(r); });
      });
      p.on("error", e => falla(e.type === "peer-unavailable" ? "no-existe" : "red"));
    });
  }
};
