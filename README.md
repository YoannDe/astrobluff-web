# AstroBluff Web & Multijoueur (v0.7)

Version web légère (`2,2 Mo`) dédiée au déploiement sur **Render.com** / **Fly.io** / **Docker** (client FR & EN + serveur WebSocket autoritaire + console Admin `/admin`).

## Déploiement en 1 clic sur Render
- Lien direct : https://render.com/deploy?repo=https://github.com/YoannDe/astrobluff-web
- Variable obligatoire : `ADMIN_PASSWORD` (10 caractères minimum).

## Lancer en local
```bash
node 03-web/serveur/server.js
```
- Jeu FR : `http://localhost:3000/`
- Game EN : `http://localhost:3000/en`
- Admin : `http://localhost:3000/admin`
