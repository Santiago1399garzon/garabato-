# Garabato

Dibuja y adivina con tus amigos, de 2 a 10 personas, desde un enlace y sin cuentas.

Quien crea la sala la aloja en su propio navegador y los demás se conectan directo a él con WebRTC (PeerJS).
No hay servidor propio ni se guarda nada de las partidas. Como la conexión es directa, los navegadores de quienes juegan intercambian sus direcciones IP.

- `juego.js`: reglas, sin red ni pantalla
- `red.js`: conexión
- `lienzo.js`: trazos y relleno
- `app.js`: pantallas
- `palabras.js`: palabras, agrega las que quieras
