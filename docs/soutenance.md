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

## Preuves publiques à recueillir

| Livrable | État |
|---|---|
| Lien du dépôt GitHub | [Dépôt privé du projet](https://github.com/amiramechim93/cloud-ecommerce-pfe), accessible aux personnes autorisées |
| VM Oracle active, IP publique et terminal SSH | À recueillir sous le compte Oracle du groupe |
| Deux URL de services HTTPS au minimum | À recueillir après démarrage des Spaces |
| Captures du build et du navigateur | À recueillir après validation des URL |
| Communication interservices et email sur Cloud | À vérifier depuis les services publics |
| Exécution GitHub Actions | [Validation GitHub réussie](https://github.com/amiramechim93/cloud-ecommerce-pfe/actions/runs/46151655912), publication Hugging Face en attente |
