# Démonstration devant le jury

## Déroulé suggéré

| Temps indicatif | Action | Preuve |
|---|---|---|
| 1 min | Présenter le problème de la PME et le choix du Cloud public | Comparatif du dossier stratégique |
| 1 min | Montrer la VM Oracle, puis expliquer le rôle de chacun des trois conteneurs | Console OCI, terminal SSH et schéma |
| 2 min | Ouvrir la boutique, rechercher un produit, relever son stock et ajouter deux unités au panier | Catalogue et panier |
| 1 min | Confirmer la commande et afficher son détail | Statut, quantité, date et total |
| 1 min | Recharger le produit et ouvrir le message de confirmation | Décrément exact, détail de commande et email |
| 1 min | Expliquer le rejeu après panne et montrer un test de stock concurrent | Journaux, test API ou résultat GitHub Actions |
| 1 min | Présenter les limites du stockage gratuit et la trajectoire vers une base transactionnelle | Matrice de conformité |

Pour le parcours local, utiliser `jury@example.test` et ouvrir Mailpit. Pour le parcours public, utiliser le code et la boîte autorisée. Préparer la version locale en parallèle avant de passer avec des données indépendantes et disponibles hors connexion.

## Vérifications réalisées en local

- Trois images Docker construites et services Compose sains. Un achat de test a été enregistré, a décrémenté le stock de 50 à 49 et son courriel est arrivé dans Mailpit.
- Test API d’intégration exécuté avec trois processus Express réels. Le scénario met en concurrence deux paniers, vérifie qu’un seul réserve le stock et couvre le rejeu des événements ainsi que le redémarrage des services.
- Tests du navigateur Edge exécutés sur la boutique servie par le conteneur Commandes. Ils vérifient le parcours desktop et le catalogue mobile.
- [Accueil local](preuves/accueil.png) · [Capture de la commande](preuves/commande.png) · [Accueil mobile](preuves/mobile.png)

Le contrôle d’intégration frontend a validé les tests unitaires et API, les builds Vite et Docker depuis les fichiers de verrouillage, et les deux parcours navigateur ordinateur et mobile. Sur une pile isolée, la commande de validation a fait passer le stock de 50 à 49 et Mailpit a reçu la confirmation.

Les lectures publiques sur Render ont renvoyé les trois produits par Catalogue et via Commandes. Le build React a également affiché ces données dans une prévisualisation locale configurée vers Render. Ce contrôle a utilisé des requêtes GET. Le [mode opératoire du frontend](cloud.md#frontend-react-indépendant-sur-render) indique les captures à réaliser après publication du site statique.

## Preuves publiques à recueillir

| Livrable | État |
|---|---|
| Lien du dépôt GitHub | [Dépôt privé du projet](https://github.com/amiramechim93/cloud-ecommerce-pfe), accessible aux personnes autorisées |
| VM Oracle active, IP publique et terminal SSH | À recueillir sous le compte Oracle du groupe |
| Deux URL de services HTTPS au minimum | [Catalogue Render](https://cloud-ecommerce-catalogue.onrender.com/products) et [Commandes Render](https://cloud-ecommerce-commandes.onrender.com/api/products), vérifiées |
| Captures du build et du navigateur | À recueillir après validation des URL |
| Communication interservices et email sur Cloud | Lecture via Commandes vérifiée sur Render. Commande nº 1 observée `Confirmed`, savon à 49 unités. Capture publique et preuve email Cloud à recueillir. |
| Exécution GitHub Actions | [Validation GitHub réussie](https://github.com/amiramechim93/cloud-ecommerce-pfe/actions/runs/46151655912), publication Hugging Face en attente |
