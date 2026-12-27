// Reglas de Garabato. Corre solo en el navegador del anfitrión, que es quien decide.
// No conoce la red ni la pantalla: recibe mensajes y entrega respuestas con enviar(id, mensaje).
const plano = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const MAX_JUGADORES = 10, LETRAS_COLOR = 10;

function distancia(a, b) {
  let f = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const g = [i];
    for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    f = g;
  }
  return f[b.length];
}

// Todo lo que llega de otros se revisa: números en rango y tamaños razonables.
const entero = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
function trazoValido(o) {
  if (!o || typeof o !== "object") return null;
  if (o.k === "i") return entero(o.c, 20) && entero(o.g, 3) && entero(o.x, 800) && entero(o.y, 600) ? { k: "i", c: o.c, g: o.g, x: o.x, y: o.y } : null;
  if (o.k === "m") return Array.isArray(o.p) && o.p.length % 2 === 0 && o.p.length <= 400 && o.p.every((v, i) => entero(v, i % 2 ? 600 : 800)) ? { k: "m", p: o.p.slice() } : null;
  if (o.k === "f") return entero(o.c, 20) && entero(o.x, 799) && entero(o.y, 599) ? { k: "f", c: o.c, x: o.x, y: o.y } : null;
  return o.k === "u" || o.k === "b" ? { k: o.k } : null;
}
function caraValida(c) {
  if (!Array.isArray(c) || c.length > 60) return [];
  let n = 0;
  for (const t of c) { if (!Array.isArray(t) || t.length % 2 || !t.every(v => entero(v, 100))) return []; n += t.length; }
  return n > 2400 ? [] : c;
}

class Juego {
  constructor({ enviar, ahora = Date.now, azar = Math.random, palabras = PALABRAS }) {
    Object.assign(this, { enviar, ahora, azar, palabras });
    this.j = []; this.fase = "sala"; this.fin = 0; this.ops = []; this.galeria = []; this.usadas = new Set(); this.vetadas = new Set();
    this.op = { rondas: 2, seg: 80, propias: [] }; this.ronda = 0; this.cola = []; this.dibuja = null; this.anfitrion = null;
  }
  get activos() { return this.j.filter(p => p.on); }
  uno(id) { return this.j.find(p => p.id === id); }

  entrar(id, m) {
    const clave = String(m.clave || "").slice(0, 40), nombre = String(m.n || "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 16) || "Alguien";
    if (this.vetadas.has(clave)) return { error: "El anfitrión te sacó de esta sala." };
    let p = clave && this.j.find(x => x.clave === clave), viejo = null;
    if (p) { viejo = p.id; if (this.dibuja === viejo) this.dibuja = id; this.cola = this.cola.map(x => x === viejo ? id : x); if (this.anfitrion === viejo) this.anfitrion = id; Object.assign(p, { id, n: nombre, on: true, cara: caraValida(m.cara) }); }
    else {
      if (this.j.length >= MAX_JUGADORES) { const i = this.j.findIndex(x => !x.on); if (i < 0) return { error: "La sala está llena." }; this.j.splice(i, 1); }
      const libres = [...Array(LETRAS_COLOR).keys()].filter(c => !this.j.some(x => x.c === c));
      p = { id, clave, n: nombre, c: libres[0] ?? 0, p: 0, on: true, ok: false, cara: caraValida(m.cara), gano: 0 };
      this.j.push(p);
      if (!this.anfitrion) this.anfitrion = id;
      if (this.fase !== "sala" && this.fase !== "final") this.cola.push(id);
      this.chat({ tipo: "sis", tx: nombre + " entró" });
    }
    this.enviar(id, { t: "caras", caras: this.j.map(x => [x.id, x.cara]) });
    for (const o of this.activos) if (o.id !== id) this.enviar(o.id, { t: "caras", caras: [[id, p.cara]] });
    this.enviar(id, { t: "lienzo", ops: this.ops });
    this.difundir();
    return { viejo: viejo !== id ? viejo : null };
  }

  salir(id) {
    const p = this.uno(id); if (!p || !p.on) return;
    p.on = false; p.desde = this.ahora();
    if (this.fase === "sala") this.j = this.j.filter(x => x !== p);
    this.chat({ tipo: "sis", tx: p.n + (this.fase === "sala" ? " salió" : " perdió la conexión") });
    this.revisarFin(); this.difundir();
  }

  recibir(id, m) {
    const p = this.uno(id); if (!p || !p.on || !m) return;
    if (m.t === "op") {
      if (this.fase !== "dibujar" || id !== this.dibuja || this.peso > 80000) return;
      const o = trazoValido(m.o); if (!o) return;
      this.peso += o.p ? o.p.length : 5; this.ops.push(o);
      for (const x of this.activos) if (x.id !== id) this.enviar(x.id, { t: "op", o });
    }
    else if (m.t === "elige") { if (this.fase === "elegir" && id === this.dibuja && this.opciones[m.i]) this.empezarDibujo(this.opciones[m.i]); }
    else if (m.t === "adivina") this.adivinar(p, String(m.tx || "").replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 80));
    else if (id !== this.anfitrion) return;
    else if (m.t === "empezar" && this.fase === "sala" && this.activos.length >= 2) this.empezar(m);
    else if (m.t === "otra" && this.fase === "final") { this.fase = "sala"; this.fin = 0; this.ops = []; this.j = this.activos; for (const x of this.j) { x.p = 0; x.gano = 0; } this.difundir(); }
    else if (m.t === "sacar" && m.id !== id) { const x = this.uno(m.id); if (x) { this.vetadas.add(x.clave); this.enviar(x.id, { t: "fuera", tx: "El anfitrión te sacó de esta sala." }); this.salir(x.id); this.j = this.j.filter(y => y !== x); this.difundir(); return { cerrar: x.id }; } }
  }

  empezar(m) {
    this.op.rondas = [1, 2, 3, 4].includes(m.rondas) ? m.rondas : 2;
    this.op.seg = [50, 80, 120].includes(m.seg) ? m.seg : 80;
    this.op.propias = [...new Set(String(m.propias || "").split(/[,\n]/).map(s => s.trim().slice(0, 30)).filter(s => plano(s).length > 1))].slice(0, 200);
    this.ronda = 0; this.cola = []; this.galeria = []; this.usadas.clear();
    for (const p of this.j) p.p = 0;
    this.siguiente();
  }

  sacarPalabra(l) {
    let q = l.filter(w => !this.usadas.has(w)); if (!q.length) q = l;
    const w = q[Math.floor(this.azar() * q.length)]; this.usadas.add(w); return w;
  }

  siguiente() {
    for (const p of this.j) { p.ok = false; p.gano = 0; }
    this.ops = []; this.peso = 0; this.palabra = null; this.dibuja = null;
    if (this.activos.length < 2) { this.fase = "espera"; this.fin = 0; this.difundir(); return; }
    let id;
    do {
      if (!this.cola.length) {
        if (this.ronda >= this.op.rondas) return this.terminar();
        this.ronda++; this.cola = this.activos.map(p => p.id);
      }
      id = this.cola.shift();
    } while (!this.uno(id)?.on);
    this.dibuja = id; this.fase = "elegir"; this.fin = this.ahora() + 15000;
    this.opciones = this.palabras.map(l => this.sacarPalabra(l));
    if (this.op.propias.length) this.opciones[0] = this.sacarPalabra(this.op.propias);
    for (const p of this.activos) this.enviar(p.id, { t: "lienzo", ops: [] });
    this.difundir();
  }

  empezarDibujo(w) {
    this.palabra = w; this.fase = "dibujar"; this.fin = this.ahora() + this.op.seg * 1000;
    const l = [...w].map((c, i) => /[\p{L}\d]/u.test(c) ? i : -1).filter(i => i >= 0), max = l.length < 4 ? 1 : Math.min(3, Math.floor(l.length / 3));
    this.orden = []; while (this.orden.length < max) this.orden.push(l.splice(Math.floor(this.azar() * l.length), 1)[0]);
    this.vistas = 0; this.difundir();
  }
  pista() { const v = new Set(this.orden.slice(0, this.vistas)); return [...this.palabra].map((c, i) => /[\p{L}\d]/u.test(c) && !v.has(i) ? "_" : c).join(""); }

  adivinar(p, tx) {
    if (!tx) return;
    const t = this.ahora(); p.ritmo = (p.ritmo || []).filter(x => t - x < 4000); if (p.ritmo.length >= 8) return; p.ritmo.push(t);
    const msg = { tipo: "msg", de: p.id, n: p.n, tx };
    if (this.fase !== "dibujar") return this.chat(msg);
    if (p.id === this.dibuja || p.ok) return this.chat({ ...msg, tipo: "sabe" }, x => x.ok || x.id === this.dibuja);   // quien ya sabe no puede soplar
    const a = plano(tx), b = plano(this.palabra);
    if ((" " + a + " ").includes(" " + b + " ") || a.replace(/ /g, "") === b.replace(/ /g, "")) {
      const resto = Math.max(0, this.fin - t) / (this.op.seg * 1000);
      p.ok = true; p.gano = 100 + Math.round(200 * resto); p.p += p.gano;
      this.chat({ tipo: "bien", tx: p.n + " adivinó" });
      this.enviar(p.id, { t: "suena", s: "bien" });
      this.revisarFin(); this.difundir();
      return;
    }
    if (b.length > 3 && distancia(a, b) === 1) { this.enviar(p.id, { t: "chat", tipo: "casi", tx: "“" + tx + "” está muy cerca" }); return; }
    this.chat(msg);
  }

  chat(m, f = () => true) { for (const p of this.activos) if (f(p)) this.enviar(p.id, { t: "chat", ...m }); }

  revisarFin() {
    if (this.fase !== "dibujar") return;
    const q = this.activos.filter(p => p.id !== this.dibuja);
    if (q.length && q.every(p => p.ok)) this.cerrarTurno("Todos adivinaron");
  }

  cerrarTurno(motivo) {
    const d = this.uno(this.dibuja), otros = this.j.filter(p => p.id !== this.dibuja && (p.on || p.ok)), bien = otros.filter(p => p.ok).length;
    if (d && bien) { d.gano = Math.round(200 * bien / otros.length); d.p += d.gano; }
    if (d && this.ops.length) this.galeria.push({ palabra: this.palabra, n: d.n, ops: this.ops });
    this.motivo = motivo; this.fase = "resultado"; this.fin = this.ahora() + 7000; this.difundir();
  }

  terminar() {
    this.fase = "final"; this.fin = 0; this.dibuja = null; this.difundir();
    for (const p of this.activos) { this.enviar(p.id, { t: "galeria", nueva: true }); for (const g of this.galeria) this.enviar(p.id, { t: "galeria", g }); }
  }

  tic() {
    const t = this.ahora();
    if (this.fase === "espera") { if (this.activos.length >= 2) this.siguiente(); return; }
    if (this.fase === "elegir" || this.fase === "dibujar") {
      const d = this.uno(this.dibuja);
      if (!d || !d.on && t - d.desde > 8000) { if (this.fase === "elegir") this.siguiente(); else this.cerrarTurno("Quien dibujaba se desconectó"); return; }
    }
    if (this.fase === "dibujar") {
      const q = 1 - (this.fin - t) / (this.op.seg * 1000), v = Math.min(this.orden.length, q > .85 ? 3 : q > .7 ? 2 : q > .45 ? 1 : 0);
      if (v > this.vistas) { this.vistas = v; this.difundir(); }
    }
    if (!this.fin || t < this.fin) return;
    if (this.fase === "elegir") this.empezarDibujo(this.opciones[0]);
    else if (this.fase === "dibujar") this.cerrarTurno("Se acabó el tiempo");
    else if (this.fase === "resultado") this.siguiente();
  }

  // Cada quien recibe solo lo que puede saber: la palabra no viaja a quien está adivinando.
  difundir() {
    const base = { t: "estado", fase: this.fase, ronda: this.ronda, rondas: this.op.rondas, seg: this.op.seg, resta: this.fin ? Math.max(0, this.fin - this.ahora()) : 0, dibuja: this.dibuja, anfitrion: this.anfitrion,
      j: this.j.map(p => ({ id: p.id, n: p.n, c: p.c, p: p.p, on: p.on, ok: p.ok, g: this.fase === "resultado" ? p.gano : 0 })) };
    for (const p of this.activos) {
      const m = { ...base, yo: p.id };
      if (this.fase === "elegir" && p.id === this.dibuja) m.opciones = this.opciones;
      if (this.fase === "dibujar") { if (p.id === this.dibuja || p.ok) m.palabra = this.palabra; else m.pista = this.pista(); }
      if (this.fase === "resultado") { m.palabra = this.palabra; m.motivo = this.motivo; }
      this.enviar(p.id, m);
    }
  }
}
