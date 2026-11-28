# Atelier Noria · Cloud e-commerce

Prototype universitaire de boutique artisanale tunisienne. React et Vite servent l’interface. Trois services Node.js et Express exposent des API REST, communiquent par HTTP et détiennent chacun leur fichier JSON. Docker Compose lance le prototype et Mailpit reçoit les courriels de démonstration.

## Démarrage local

Depuis la racine, avec Docker Desktop démarré et Docker Compose v2.

```powershell
docker compose -p atelier-noria up --build --wait
docker compose -p atelier-noria ps
```

| Accès | Configuration de ce poste | Nouveau clone sans fichier .env |
|---|---|---|
| Boutique | http://localhost:8081 | http://localhost:8080 |
| Catalogue | http://localhost:3101/products | http://localhost:3001/products |
| Commandes | http://localhost:3102/orders | http://localhost:3002/orders |
| Notifications | http://localhost:3103/notifications | http://localhost:3003/notifications |
| Boîte de démonstration | http://localhost:8025 | http://localhost:8025 |

Le fichier local `.env`, ignoré par Git, mappe les ports libres et désigne les sources JSON historiques. Sur un autre poste, copier `.env.example` vers `.env` permet de modifier les valeurs. Le nom de projet `atelier-noria` isole cette installation des conteneurs précédents. Les URL des services répondent également à `/health`.

```powershell
docker compose -p atelier-noria stop
```

## Parcours local

1. Ouvrir la boutique, choisir un produit et vérifier le stock indiqué.
2. Ajouter deux unités, ouvrir le panier, ajuster la quantité et saisir `jury@example.test`.
3. Confirmer, lire la commande dans **Mes commandes** et actualiser le catalogue.
4. Ouvrir Mailpit pour afficher le message reçu. Vérifier le statut d’envoi dans l’API Notifications.

L’adresse de démonstration est fictive. Mailpit reçoit le message dans un serveur SMTP local. La boutique gère la consultation de produits, la recherche, les catégories, la pagination, le panier, la validation de commande et l’historique de ce navigateur. Les illustrations sont générées pour ce projet.

Notifications accepte les événements par `POST /notify` avec le jeton interservices. La configuration Compose utilise Mailpit par défaut. Le [guide Notifications](docs/cloud.md#notifications-sur-render-et-envoi-réel) décrit le relais SMTP authentifié, l’option HTTPS pour Render Free et le câblage côté Commandes.

## Développement et tests

Utiliser Node.js 22 (22.12 ou supérieur) ou 24 et npm. Le serveur Vite relaie `/api` vers Commandes sur le port hôte `ORDERS_PORT` du `.env` à la racine. Le port de repli est `3002` et la configuration de ce poste utilise `3102`. Pour lire les API Render depuis le frontend local, régler `VITE_API_PROXY` sur l’origine HTTPS de Commandes avant de lancer Vite. Voir [les configurations locale et Render](docs/cloud.md#frontend-react-indépendant-sur-render).

```powershell
npm ci
npm ci --prefix catalogue
npm ci --prefix commandes
npm ci --prefix notifications
npm ci --prefix frontend
npm test
npm test --prefix frontend
npm run build --prefix frontend
npm run dev --prefix frontend
```

Les deux commandes suivantes créent des commandes et décrémentent le stock. Les lancer sur une pile Compose de test, en réglant au besoin `WEB_URL`, `CATALOGUE_TEST_URL`, `NOTIFICATIONS_TEST_URL` et `MAILPIT_TEST_URL`. Installer le navigateur avec `npx playwright install chromium`, ou régler `BROWSER_CHANNEL=msedge` si Edge est installé.

```powershell
npm run test:compose
npm run test:browser
```

Le scénario API couvre les entrées invalides, les accès protégés, le stock insuffisant, un conflit concurrent, les requêtes répétées, la reprise après indisponibilité et la persistance au redémarrage. Le test Compose vérifie le stock, la commande et la réception d’un email. Les tests navigateur couvrent le parcours d’achat, le panier après rechargement, le responsive, les erreurs réseau et le filtrage.

## Documentation

- [Matrice de conformité et audit](docs/conformite.md)
- [Dossier de recommandation stratégique et technique](docs/recommandation.md)
- [Schéma d’architecture en image](docs/architecture.png), [source Draw.io](docs/architecture.drawio) et [documentation technique des API](docs/technique.md)
- [Déploiement Oracle Cloud, Hugging Face et GitHub Actions](docs/cloud.md)
- [Déroulé et preuves locales pour la soutenance](docs/soutenance.md)
- [Visuels du catalogue](docs/visuels.md)

Les fichiers de départ dans `seed/` servent au clone public. Les anciens fichiers JSON restent sur ce poste. Le déploiement externe, la VM OCI et leurs preuves restent à réaliser sous le compte du groupe. Les volumes locaux permettent une démonstration persistante.
