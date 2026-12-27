// Dibuja una lista de trazos en un lienzo de 800 × 600, igual para todos.
const COLORES = ["#1b1b1f", "#7d8290", "#ffffff", "#e5322d", "#ff8a1f", "#ffd21f", "#7ccf3b", "#1f8a4c", "#38b6ff", "#2348d8", "#8a3fd1", "#ff6fb1", "#8b5230", "#f3c19c"];
const GROSORES = [4, 10, 22, 44];

class Lienzo {
  constructor(c) { this.c = c; c.width = 800; c.height = 600; this.x = c.getContext("2d", { willReadFrequently: true }); this.poner([]); }
  poner(ops) { this.ops = ops.slice(); this.pintar(); }
  pintar() { this.x.fillStyle = "#fff"; this.x.fillRect(0, 0, 800, 600); this.u = null; for (const o of Lienzo.vigentes(this.ops)) this.una(o); }
  // Deshacer quita el último trazo completo o relleno.
  static vigentes(ops) {
    const g = [];
    for (const o of ops) { if (o.k === "b") g.push([o]); else if (o.k === "u") g.pop(); else if (o.k === "m") { if (g.length) g[g.length - 1].push(o); } else g.push([o]); }
    let i = g.length; while (i > 0 && g[i - 1][0].k !== "b") i--;
    return g.slice(i).flat();
  }
  agregar(o) { this.ops.push(o); if (o.k === "u" || o.k === "b") this.pintar(); else this.una(o); }
  una(o) {
    const x = this.x;
    if (o.k === "i") { this.u = o; x.fillStyle = COLORES[o.c] || "#000"; x.beginPath(); x.arc(o.x, o.y, GROSORES[o.g] / 2, 0, 7); x.fill(); this.px = o.x; this.py = o.y; }
    else if (o.k === "m" && this.u) {
      x.strokeStyle = COLORES[this.u.c] || "#000"; x.lineWidth = GROSORES[this.u.g]; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(this.px, this.py);
      for (let i = 0; i < o.p.length; i += 2) x.lineTo(this.px = o.p[i], this.py = o.p[i + 1]);
      x.stroke();
    }
    else if (o.k === "f") this.rellenar(o.x, o.y, COLORES[o.c] || "#000");
  }
  rellenar(x0, y0, color) {
    const W = 800, H = 600, im = this.x.getImageData(0, 0, W, H), d = im.data, n = parseInt(color.slice(1), 16), R = n >> 16, G = n >> 8 & 255, B = n & 255;
    const s = (y0 * W + x0) * 4, r = d[s], g = d[s + 1], b = d[s + 2];
    if (Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) < 6) return;
    const visto = new Uint8Array(W * H), igual = i => !visto[i] && Math.abs(d[i * 4] - r) + Math.abs(d[i * 4 + 1] - g) + Math.abs(d[i * 4 + 2] - b) < 110, p = [y0 * W + x0];
    while (p.length) {
      let i = p.pop(); if (!igual(i)) continue;
      const fila = Math.floor(i / W) * W; while (i > fila && igual(i - 1)) i--;
      let ar = false, ab = false;
      for (; i < fila + W && igual(i); i++) {
        visto[i] = 1; d[i * 4] = R; d[i * 4 + 1] = G; d[i * 4 + 2] = B;
        if (i >= W) { const q = igual(i - W); if (q && !ar) p.push(i - W); ar = q; }
        if (i < W * (H - 1)) { const q = igual(i + W); if (q && !ab) p.push(i + W); ab = q; }
      }
    }
    this.x.putImageData(im, 0, 0);
  }
}
