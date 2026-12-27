// Pantallas de Garabato y paso de mensajes entre la red y el juego.
const $ = id => document.getElementById(id), TONOS = ["#ff6b5e", "#38b6ff", "#ffd21f", "#5fd06f", "#c58bff", "#ff9d3c", "#ff86c0", "#3fd6c4", "#b9c2ff", "#d2a679"];
const el = (t, c, tx) => { const e = document.createElement(t); if (c) e.className = c; if (tx != null) e.textContent = tx; return e; };
const guarda = (s, k, v) => { try { return v === undefined ? s().getItem(k) : s().setItem(k, v); } catch (e) { return null; } }, L = () => localStorage, S = () => sessionStorage;
let con = null, sala = null, soyAnfitrion = false, codigo = "", E = null, caras = new Map(), limite = 0, volviendo = false, terminado = false;

/* ---------- Mi cara ---------- */
let cara = []; try { cara = caraValida(JSON.parse(guarda(L, "garabato.cara") || "[]")); } catch (e) { }
function pintarCara(c, trazos, nombre) {
  const x = c.getContext("2d"), k = c.width / 100; x.clearRect(0, 0, c.width, c.height); x.lineWidth = 4 * k; x.lineCap = x.lineJoin = "round"; x.strokeStyle = x.fillStyle = "#1b1b3a";
  if (!trazos || !trazos.length) { if (nombre) { x.font = "700 " + 52 * k + "px system-ui"; x.textAlign = "center"; x.textBaseline = "alphabetic"; x.fillText([...nombre][0].toUpperCase(), 50 * k, 69 * k); } return; }
  for (const t of trazos) { x.beginPath(); x.moveTo(t[0] * k, t[1] * k); if (t.length === 2) x.lineTo(t[0] * k + .1, t[1] * k); for (let i = 2; i < t.length; i += 2) x.lineTo(t[i] * k, t[i + 1] * k); x.stroke(); }
}
function avatar(p, t) { const c = el("canvas", "av"); c.width = c.height = t; c.style.setProperty("--c", TONOS[p.c]); pintarCara(c, caras.get(p.id), p.n); return c; }
function verCara() { pintarCara($("cara"), cara); $("caraT").hidden = cara.length > 0; $("caraB").hidden = !cara.length; }
{
  const c = $("cara"); let t = null;
  const pt = e => { const r = c.getBoundingClientRect(), f = (a, b, w) => Math.max(0, Math.min(100, Math.round((a - b) / w * 100))); return [f(e.clientX, r.left, r.width), f(e.clientY, r.top, r.height)]; };
  c.onpointerdown = e => { if (cara.length >= 60 || cara.flat().length > 2300) return; c.setPointerCapture(e.pointerId); cara.push(t = pt(e)); verCara(); };
  c.onpointermove = e => { if (!t || cara.flat().length > 2390) return; const p = pt(e), n = t.length; if (p[0] !== t[n - 2] || p[1] !== t[n - 1]) { t.push(...p); verCara(); } };
  c.onpointerup = c.onpointercancel = () => { t = null; guarda(L, "garabato.cara", JSON.stringify(cara)); };
  $("caraB").onclick = () => { cara = []; guarda(L, "garabato.cara", "[]"); verCara(); };
}

/* ---------- Sonido ---------- */
let audio = null, suena = guarda(L, "garabato.son") !== "0";
function nota(...n) { if (!suena) return; try { audio = audio || new AudioContext(); n.forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .09; o.type = "triangle"; o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .24); }); } catch (e) { } }
function verSon() { $("son").innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z"/>' + (suena ? '<path d="M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11"/>' : '<path d="m17 9 5 6M22 9l-5 6"/>') + "</svg>"; $("son").setAttribute("aria-pressed", suena); }
$("son").onclick = () => { suena = !suena; guarda(L, "garabato.son", suena ? "1" : "0"); verSon(); };

/* ---------- Entrar ---------- */
const ERR = { "no-existe": "No encontramos esa sala. Revisa el código o pide un enlace nuevo.", red: "No se pudo conectar. Prueba con otra red, por ejemplo los datos del celular." };
const mostrar = id => { for (const x of ["inicio", "sala", "juego", "final"]) $(x).hidden = x !== id; };
const corte = t => { $("corte").hidden = !t; $("corte").textContent = t || ""; };
const limpio = s => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
function clave() { let k = guarda(S, "garabato.clave"); if (!k) { k = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now(); guarda(S, "garabato.clave", k); } return k; }
const saludo = () => ({ t: "hola", n: $("nombre").value.trim(), clave: clave(), cara });
function ocupado(si) { for (const b of [$("crear"), $("unir")]) b.disabled = si; $("error").textContent = si ? "Conectando..." : ""; }

async function crear() {
  ocupado(true);
  const abc = "ABCDEFGHJKMNPQRTUVWXYZ2346789";
  for (let i = 0; ; i++) {
    codigo = [...crypto.getRandomValues(new Uint8Array(6))].map(b => abc[b % abc.length]).join("");
    try { await hospedar(codigo); break; } catch (e) { if (e.message !== "ocupado" || i > 3) { ocupado(false); $("error").textContent = ERR.red; return; } }
  }
  ocupado(false); soyAnfitrion = true; history.replaceState(null, "", "#" + codigo);
}

// El anfitrión también juega: usa una conexión interna igual a la de los demás.
async function hospedar(c) {
  const conex = new Map(), juego = new Juego({ enviar: (id, m) => { const k = conex.get(id); if (k) k.enviar(m); } }); let n = 0;
  const alEntrar = k => {
    const id = "j" + (++n) + Math.random().toString(36).slice(2, 6); let dentro = false; k.visto = Date.now();
    k.alMensaje = m => {
      k.visto = Date.now(); if (!m || typeof m !== "object") return;
      if (m.t === "ping") return k.enviar({ t: "pong" });
      if (!dentro) {
        if (m.t !== "hola") return;
        conex.set(id, k); const r = juego.entrar(id, m);
        if (r.error) { k.enviar({ t: "fuera", tx: r.error }); conex.delete(id); setTimeout(k.cerrar, 500); return; }
        dentro = true; if (r.viejo) { const v = conex.get(r.viejo); conex.delete(r.viejo); if (v) v.cerrar(); }
        return;
      }
      const r = juego.recibir(id, m); if (r && r.cerrar) { const v = conex.get(r.cerrar); conex.delete(r.cerrar); if (v) setTimeout(v.cerrar, 500); }
    };
    k.alCerrar = () => { if (dentro && conex.get(id) === k) { conex.delete(id); juego.salir(id); } };
  };
  const r = await Red.crear(c, alEntrar);
  const copia = m => structuredClone(m), yo = { alMensaje: null }, otro = { alMensaje: null };
  yo.enviar = m => queueMicrotask(() => otro.alMensaje(copia(m))); otro.enviar = m => queueMicrotask(() => yo.alMensaje(copia(m))); yo.cerrar = otro.cerrar = () => { }; otro.local = true;
  alEntrar(otro); con = yo; con.alMensaje = recibir; con.enviar(saludo());
  setInterval(() => { juego.tic(); const t = Date.now(); for (const [id, k] of conex) if (!k.local && t - k.visto > 15000) { conex.delete(id); juego.salir(id); k.cerrar(); } }, 250);
  sala = { red: r, juego };
}

async function unir(c, otraVez) {
  const k = await Red.unir(c); con = k; let visto = Date.now();
  k.alMensaje = m => { visto = Date.now(); recibir(m); };
  const pulso = setInterval(() => { k.enviar({ t: "ping" }); if (Date.now() - visto > 15000) k.cerrar(), perdido(); }, 3000);
  const perdido = () => { clearInterval(pulso); if (con === k) { con = null; volver(); } };
  k.alCerrar = perdido; k.enviar(saludo());
}
async function volver() {
  if (volviendo || terminado) return; volviendo = true; corte("Se perdió la conexión. Volviendo a entrar...");
  const hasta = Date.now() + 20000;
  for (let i = 0; Date.now() < hasta && !terminado; i++) { try { await unir(codigo); corte(); volviendo = false; return; } catch (e) { await new Promise(r => setTimeout(r, 1500 + i * 700)); } }
  volviendo = false; if (!terminado) { terminado = true; corte(); mostrar("inicio"); $("error").textContent = "La sala se cerró o perdiste la conexión."; terminado = false; }
}
async function entrar() {
  codigo = limpio($("codigo").value); if (!$("fInicio").reportValidity()) return;
  if (codigo.length !== 6) { $("error").textContent = "El código tiene 6 letras o números."; return; }
  terminado = false; ocupado(true);
  try { await unir(codigo); ocupado(false); history.replaceState(null, "", "#" + codigo); } catch (e) { ocupado(false); $("error").textContent = ERR[e.message] || ERR.red; }
}
$("fInicio").onsubmit = e => { e.preventDefault(); guarda(L, "garabato.nombre", $("nombre").value.trim()); if ($("crear").dataset.unir) entrar(); else crear(); };
$("unir").onclick = () => { guarda(L, "garabato.nombre", $("nombre").value.trim()); entrar(); };
$("codigo").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("unir").click(); } };
addEventListener("beforeunload", e => { if (soyAnfitrion && E && E.j.length > 1) e.preventDefault(); });

/* ---------- Mensajes del anfitrión ---------- */
const lienzo = new Lienzo($("lienzo")); let dibujos = [];
function recibir(m) {
  if (!m || typeof m !== "object") return;
  if (m.t === "estado") ver(m);
  else if (m.t === "op") lienzo.agregar(m.o);
  else if (m.t === "lienzo") lienzo.poner(m.ops);
  else if (m.t === "caras") { for (const [id, c] of m.caras) caras.set(id, caraValida(c)); if (E) ver(E, true); }
  else if (m.t === "chat") chat(m);
  else if (m.t === "suena") nota(660, 880, 1175);
  else if (m.t === "galeria") { if (m.nueva) { dibujos = []; $("galeria").replaceChildren(); $("galT").hidden = true; } else cuadro(m.g); }
  else if (m.t === "fuera") { terminado = true; const k = con; con = null; if (k) k.cerrar(); mostrar("inicio"); $("error").textContent = m.tx; }
}
function chat(m) {
  const c = $("mensajes"), p = el("p", m.tipo), abajo = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
  if (m.n) p.append(el("b", "", m.n + ": ")); p.append(m.tx); c.append(p); while (c.children.length > 150) c.firstChild.remove(); if (abajo) c.scrollTop = c.scrollHeight;
}

/* ---------- Pantallas ---------- */
const yo = () => E.j.find(p => p.id === E.yo);
function ver(m, igual) {
  const antes = E; E = m; if (!igual) limite = m.resta ? performance.now() + m.resta : 0;
  const cambio = !antes || antes.fase !== m.fase || antes.dibuja !== m.dibuja, jefe = m.anfitrion === m.yo;
  if (m.fase === "sala") {
    mostrar("sala"); $("salaC").textContent = codigo; $("enlace").value = location.href.split("#")[0] + "#" + codigo;
    $("salaJ").replaceChildren(...m.j.map(p => { const d = el("div", "per"); d.append(avatar(p, 160), el("div", "", p.n)); if (jefe && p.id !== m.yo) { const b = el("button", "", "Sacar"); b.onclick = () => con.enviar({ t: "sacar", id: p.id }); d.append(b); } return d; }));
    $("ajustes").hidden = !jefe; $("esperando").hidden = jefe; $("empezar").disabled = m.j.length < 2; $("empezar").textContent = m.j.length < 2 ? "Falta alguien más" : "Empezar"; return;
  }
  if (m.fase === "final") {
    mostrar("final"); const o = [...m.j].sort((a, b) => b.p - a.p), g = o.filter(p => p.p === o[0].p);
    $("gana").textContent = o[0].p === 0 ? "Nadie sumó puntos" : g.length > 1 ? "Empate entre " + g.map(p => p.n).join(" y ") : g[0].id === m.yo ? "¡Ganaste!" : "Ganó " + g[0].n;
    $("podio").replaceChildren(...o.map(p => { const l = el("li"); l.append(avatar(p, 160), el("div", "", p.n), el("span", "", p.p)); return l; }));
    $("otra").hidden = !jefe; $("otraE").hidden = jefe; if (cambio && !igual) nota(523, 659, 784, 1047); return;
  }
  mostrar("juego"); const mio = m.dibuja === m.yo, dibujando = mio && m.fase === "dibujar", d = m.j.find(p => p.id === m.dibuja);
  $("juego").classList.toggle("dibujando", dibujando); $("utiles").hidden = !dibujando; $("lienzo").classList.toggle("mio", dibujando); if (!dibujando) trazo = null;
  $("ronda").textContent = "Ronda " + m.ronda + " de " + m.rondas;
  $("palabra").textContent = m.palabra || m.pista || ""; $("palabra").className = m.pista ? "pista" : "";
  $("palabra").setAttribute("aria-label", m.pista ? "Palabra de " + m.pista.replace(/ /g, "").length + " letras" : m.palabra || "");
  $("lista").replaceChildren(...[...m.j].sort((a, b) => b.p - a.p).map(p => { const l = el("li", (p.ok ? "ok " : "") + (p.id === m.dibuja ? "dib " : "") + (p.on ? "" : "off")); l.append(avatar(p, 88), el("b", "", p.n + (p.id === m.yo ? " (tú)" : "")), el("span", "", !p.on ? "Sin conexión" : p.p + (p.id === m.dibuja ? ", dibuja" : p.ok ? ", ya sabe" : ""))); return l; }));
  $("tx").placeholder = m.fase !== "dibujar" ? "Escribe un mensaje" : mio || yo().ok ? "Escribe un mensaje" : "¿Qué es?";
  if (cambio && m.fase === "dibujar" && !igual) { nota(440, 660); if (!mio && matchMedia("(min-width:861px)").matches) $("tx").focus(); }
  const c = $("capa"); c.hidden = m.fase === "dibujar"; if (!cambio && m.fase !== "resultado") return; c.replaceChildren();
  if (m.fase === "elegir" && mio && m.opciones) { const o = el("div", "ops"); m.opciones.forEach((w, i) => { const b = el("button", "fuerte", w); b.onclick = () => con.enviar({ t: "elige", i }); o.append(b); }); c.append(el("h2", "", "Te toca. ¿Qué dibujas?"), o); if (!igual) nota(784, 988); }
  else if (m.fase === "elegir") c.append(el("h2", "", (d ? d.n : "Alguien") + " está eligiendo palabra"));
  else if (m.fase === "espera") c.append(el("h2", "", "Esperando a que vuelva alguien"), el("p", "", "Se necesitan al menos 2 personas."));
  else if (m.fase === "resultado") { const u = el("ul"); [...m.j].filter(p => p.g).sort((a, b) => b.g - a.g).forEach(p => u.append(el("li", "", p.n + " +" + p.g))); c.append(el("p", "", m.motivo), el("h2", "", "Era: " + m.palabra), u); }
}
let ultimo = -1;
setInterval(() => { if (!E || $("juego").hidden) return; const s = limite ? Math.max(0, Math.ceil((limite - performance.now()) / 1000)) : 0; $("reloj").textContent = limite ? s : ""; const poco = E.fase === "dibujar" && s <= 10; $("reloj").classList.toggle("poco", poco); if (poco && s !== ultimo && s > 0) nota(330); ultimo = s; }, 200);

function cuadro(g) {
  const f = el("figure"), c = el("canvas"), l = new Lienzo(c), k = el("figcaption"), s = el("span", "", g.palabra), b = el("button", "", "Guardar"); l.poner(g.ops); s.append(el("small", "", "por " + g.n));
  b.onclick = () => c.toBlob(x => { const a = el("a"); a.href = URL.createObjectURL(x); a.download = plano(g.palabra).replace(/ /g, "-") + ".png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  k.append(s, b); f.append(c, k); $("galeria").append(f); $("galT").hidden = false;
}

/* ---------- Sala y charla ---------- */
const opc = { rondas: 2, seg: 80 };
for (const g of document.querySelectorAll(".seg")) g.onclick = e => { const b = e.target.closest("button"); if (!b) return; opc[g.dataset.k] = +b.dataset.v; for (const x of g.children) x.setAttribute("aria-pressed", x === b); };
$("ajustes").onsubmit = e => { e.preventDefault(); con.enviar({ t: "empezar", ...opc, propias: $("propias").value }); };
$("copiar").onclick = async () => { try { await navigator.clipboard.writeText($("enlace").value); $("copiar").textContent = "Copiado"; } catch (e) { $("enlace").select(); $("copiar").textContent = "Cópialo con Ctrl+C"; } setTimeout(() => $("copiar").textContent = "Copiar enlace", 1800); };
$("otra").onclick = () => con.enviar({ t: "otra" });
$("fChat").onsubmit = e => { e.preventDefault(); const t = $("tx").value.trim(); if (t && con) { con.enviar({ t: "adivina", tx: t }); $("tx").value = ""; } };

/* ---------- Dibujar ---------- */
let color = 0, grosor = 1, herr = "pincel", trazo = null, bufer = [];
const puedo = () => E && con && E.fase === "dibujar" && E.dibuja === E.yo, mandar = o => { lienzo.agregar(o); con.enviar({ t: "op", o }); };
COLORES.forEach((c, i) => { const b = el("button"); b.style.setProperty("--k", c); b.setAttribute("aria-label", ["Negro", "Gris", "Blanco, borrador", "Rojo", "Naranja", "Amarillo", "Verde claro", "Verde", "Celeste", "Azul", "Morado", "Rosado", "Café", "Piel"][i]); b.onclick = () => { color = i; verUtiles(); }; $("colores").append(b); });
GROSORES.forEach((g, i) => { const b = el("button"), p = el("i"); p.style.width = p.style.height = Math.min(30, g * .6 + 3) + "px"; b.append(p); b.setAttribute("aria-label", "Grosor " + (i + 1)); b.onclick = () => { grosor = i; herr = "pincel"; verUtiles(); }; $("grosores").append(b); });
for (const b of document.querySelectorAll("[data-h]")) b.onclick = () => { herr = b.dataset.h; verUtiles(); };
function verUtiles() { [...$("colores").children].forEach((b, i) => b.setAttribute("aria-pressed", i === color)); [...$("grosores").children].forEach((b, i) => b.setAttribute("aria-pressed", i === grosor)); for (const b of document.querySelectorAll("[data-h]")) b.setAttribute("aria-pressed", b.dataset.h === herr); }
$("deshacer").onclick = () => { if (puedo()) { soltar(); mandar({ k: "u" }); } }; $("limpiar").onclick = () => { if (puedo()) { soltar(); mandar({ k: "b" }); } };
const punto = e => { const r = $("lienzo").getBoundingClientRect(); return [Math.max(0, Math.min(799, Math.round((e.clientX - r.left) / r.width * 800))), Math.max(0, Math.min(599, Math.round((e.clientY - r.top) / r.height * 600)))]; };
function soltar() { vaciar(); trazo = null; }
function vaciar() { while (bufer.length) mandar({ k: "m", p: bufer.splice(0, 400) }); }
setInterval(() => { if (bufer.length) { if (puedo()) vaciar(); else bufer = []; } }, 33);
$("lienzo").onpointerdown = e => { if (!puedo() || e.button || trazo !== null) return; $("lienzo").setPointerCapture(e.pointerId); const [x, y] = punto(e); if (herr === "relleno") return mandar({ k: "f", c: color, x, y }); trazo = e.pointerId; mandar({ k: "i", c: color, g: grosor, x, y }); };
$("lienzo").onpointermove = e => { if (e.pointerId !== trazo) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) bufer.push(...punto(q)); };
$("lienzo").onpointerup = $("lienzo").onpointercancel = e => { if (e.pointerId === trazo) soltar(); };

/* ---------- Arranque ---------- */
addEventListener("hashchange", () => { if (limpio(location.hash) !== codigo) location.reload(); });
$("nombre").value = guarda(L, "garabato.nombre") || ""; verCara(); verSon(); verUtiles();
{ const c = limpio(location.hash); if (c.length === 6) { $("codigo").value = c; $("crear").textContent = "Entrar a la sala"; $("crear").dataset.unir = 1; $("conCodigo").hidden = true; $("lema").textContent = "Te invitaron a jugar. Uno dibuja, los demás adivinan."; } }
