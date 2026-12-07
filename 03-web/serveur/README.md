# AstroBluff — Serveur Multijoueur Temps Réel (v0.7)

Serveur **WebSocket autoritaire (zéro dépendance externe)** permettant de jouer à **AstroBluff** en ligne de **2 à 6 joueurs** (humains uniquement ou mixés avec des IA), avec prise en charge complète du jeu de base et des **4 extensions modulaires**.

## Sécurité & anti-triche intégrée
- **100 % autoritaire côté serveur** : le paquet, les mains secrètes, les cartes face cachée du Sas scellé et les Missions `E1` ne quittent jamais le serveur.
- Chaque joueur reçoit uniquement sa propre main, sa propre Mission, et les informations publiques de la table.
- **Reconnexion transparente** : un jeton de session (`sessionStorage`) permet à un joueur qui rafraîchit son navigateur mobile de reprendre sa place et sa main instantanément.
- **Remplacement IA d'urgence** : si un joueur se déconnecte en pleine partie, l'hôte peut le remplacer par un pilote IA en 1 clic.
- **Bilingue FR / EN simultané** : un joueur sur `jouer.html` (FR) et un joueur sur `play.html` (EN) peuvent jouer dans le même salon, chacun dans sa langue.

---

## 1. Lancer en local (test immédiat sur ton Mac / réseau Wi-Fi)

```bash
cd 03-web/serveur
node server.js
```

Puis ouvre dans 2 onglets (ou sur un téléphone connecté au même Wi-Fi avec ton IP locale) :
- **FR :** `http://localhost:3000/03-web/fr/jouer.html`
- **EN :** `http://localhost:3000/03-web/en/play.html`
- **Console Admin :** `http://localhost:3000/admin` *(mot de passe par défaut **en local uniquement** : `astrobluff-admin`, à personnaliser avec `ADMIN_PASSWORD="ton-mot-de-passe"`)*

### Console d'administration (`/admin`)
- **Accès & sécurité :** mode Ouvert / Sur invitation (codes beta) / Maintenance, bandeau d'annonce public, activation/désactivation Solo ou Multijoueur, liste de pseudos bannis, registre strict des licences.
- **Licences :** génération par lot (1 à 50) de clés officielles (`SEC1`, `CONT`, `CMDT`, `CONV`, `FULL`), liens magiques `?unlock=...`, plafond d'activations, révocation immédiate côté serveur, export CSV.
- **Extensions :** bascule de chaque extension en *Licence requise*, *Gratuit pour tous (mode démo)* ou *Désactivée*.
- **Salons en direct :** supervision temps réel, création de salon pré-configuré, annonce dans un salon ou sur tout le serveur, expulsion d'un joueur, fermeture d'un salon.

Clique sur **« 🌐 Multijoueur en ligne »**, crée un salon dans le premier onglet, puis ouvre le lien d'invitation (ou saisis le code à 4 caractères) dans le second onglet.

### Lancer la suite de tests automatisés
```bash
cd 03-web/serveur
node test.js
```

---

## Sécurité en production

| Variable | Rôle |
|---|---|
| `NODE_ENV=production` | Le serveur **refuse de démarrer** sans `ADMIN_PASSWORD` (10 caractères minimum) : le mot de passe par défaut n'existe qu'en local. Le **registre strict des licences** devient actif par défaut. |
| `ADMIN_PASSWORD` | Mot de passe de la console `/admin`. |
| `TRUST_PROXY=1` | À activer **uniquement derrière un reverse-proxy de confiance** (Render, Fly.io…) : l'IP cliente est lue dans la dernière entrée de `X-Forwarded-For`. Sans cette variable, l'en-tête est ignoré (il est falsifiable). |
| `ADMIN_DATA_FILE` | Chemin du fichier de données (licences émises, codes d'invitation, journal). À placer sur un **disque persistant**. |

- **Licences vérifiées par le serveur** : à la création d'un salon, le client envoie ses clés ; le serveur vérifie lui-même qu'une clé valide (et, en mode strict, **émise par la console admin**) couvre chaque extension en mode « Licence requise ». Un joueur ne peut plus activer une extension en modifiant son navigateur.
- **Registre strict** : le « sel » de signature est lisible dans `jouer.html`/`play.html`, donc une clé à signature valide peut être fabriquée par n'importe qui. Seules les clés générées depuis la console admin sont acceptées en mode strict. Les clés produites hors ligne par `outils/generer_cles.py` ne le sont **pas** tant qu'elles ne sont pas enregistrées.
- **Limites de requêtes** : connexion admin (10 essais/IP + plafond global), vérification de licence (30/min/IP) et de code d'invitation (20/min/IP).

---

## 2. Déployer gratuitement en ligne (en 2 minutes)

### Option A — Render.com (recommandé, gratuit)
1. Pousse ce dépôt sur GitHub.
2. Sur [Render.com](https://render.com), clique sur **New → Web Service** (ou **Blueprint** en utilisant `03-web/serveur/render.yaml`).
   - **Root Directory :** `03-web/serveur`
   - **Build Command :** *(laisser vide)*
   - **Start Command :** `node server.js`
   - **Health Check Path :** `/health`
3. Render te donne une URL publique, par exemple `https://astrobluff-multiplayer.onrender.com`.
   - Tu peux jouer directement sur `https://astrobluff-multiplayer.onrender.com/` !
   - Ou, si tu gardes ton site statique sur **Netlify** (`astrobluff.ch`), renseigne simplement `DEFAULT_WS_URL = 'wss://astrobluff-multiplayer.onrender.com/ws'` en haut de `03-web/multiplayer.js` (ou passe `?server=wss://...` dans l'URL).

### Option B — Fly.io / Railway / VPS (via Docker)
Depuis la racine du dépôt :
```bash
docker build -f 03-web/serveur/Dockerfile -t astrobluff-multi .
docker run -p 3000:3000 -e ADMIN_PASSWORD="un-mot-de-passe-solide" -v astrobluff-data:/app/03-web/serveur/data astrobluff-multi
```
