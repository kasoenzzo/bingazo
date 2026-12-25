# Bingazo

- `public/`: el juego web.
- `server/` y `wrangler.jsonc`: el servidor de salas, para Cloudflare Workers.
- `tienda/`: las apps de iPhone y Android (Capacitor). La dirección del servidor está en `tienda/www/servidor.js`.
- `.github/workflows/apps.yml`: compila las dos apps cuando cambia `tienda/`.
