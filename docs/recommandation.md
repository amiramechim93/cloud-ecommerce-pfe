# Recommandation de cloudification

**Cas étudié** — PME tunisienne de commerce électronique, cinq employés, pic de ventes lors des campagnes. Le cas et ses incidents sont issus du sujet universitaire. Atelier Noria est le prototype qui illustre la recommandation.

## Diagnostic

| Situation | Risque pour la PME | Besoin |
|---|---|---|
| Site et MySQL sur un serveur vieillissant | Panne unique, interruption des ventes, perte de données | Hébergement supervisé, sauvegarde et restauration testée |
| Campagnes saisonnières | Saturation, temps d’attente et abandon du panier | Mesure des pics, capacité élastique et limites applicatives |
| Newsletter manuelle | Charge d’exploitation et erreurs de ciblage | Envoi transactionnel et marketing différenciés, avec consentement |
| Absence d’analyse client | Visibilité commerciale insuffisante | Indicateurs agrégés, traçabilité et contrôle d’accès |
| Petite équipe | Faible temps disponible pour l’administration du serveur | Services gérés, procédures courtes et configuration déclarative |

Fonctions du prototype. Consulter les articles, vérifier la disponibilité, constituer un panier, passer commande et recevoir la confirmation. Besoins transverses. Intégrité du stock, reprise après panne partielle, confidentialité des adresses, suivi de service et coûts compatibles avec une démonstration gratuite. Mesures à établir en exploitation. Taux d’erreurs et latence en campagne, temps de restauration et volume de perte acceptable. La PME doit fixer ses objectifs de service à partir de son trafic et de son coût d’interruption.

## Modèle de déploiement

| Modèle | Budget | Sécurité et maîtrise | Flexibilité | Compétences |
|---|---|---|---|---|
| Public | Faible effort de mise en route, consommation à suivre | Contrôles du fournisseur et configuration des accès par la PME | Hébergement géré, capacité ajustable selon l’offre | Docker, CI/CD, secrets et supervision |
| Privé | Achat, infogérance et continuité financés par la PME | Maîtrise physique, sécurité et disponibilité à exploiter | Évolutions liées au parc disponible | Réseau, serveurs, sauvegarde et astreinte |
| Hybride | Double environnement et coûts de liaison | Segmentation et flux intersites à administrer | Migration progressive du système commercial | Réseau intersite, observabilité et sécurité réparties |

**Recommandation** — Cloud public pour le prototype et la première étape de migration. La PME réduit l’exploitation physique et peut construire des contrôles d’accès et de sauvegarde à sa mesure. Un modèle hybride est envisageable pendant une migration MySQL si des données doivent rester sur site. Les offres gratuites de démonstration ont des limites de capacité et de disponibilité. Un passage en production suppose un budget, une politique de données et des objectifs de reprise validés.

Le [schéma d’architecture](architecture.png) présente le prototype Compose et ses conteneurs publics cibles. La VM Oracle est un atelier IaaS et une solution de repli pour la démonstration du groupe.

## Modèles de service et responsabilités

| Besoin | Modèle | Fournisseur | Équipe PME | Usage |
|---|---|---|---|---|
| VM d’exercice | IaaS | Matériel, réseau physique, hyperviseur | Ubuntu, SSH, Docker, correctifs et accès réseau | Partie 2 |
| Hébergement des images | PaaS | Hôtes, lancement des conteneurs, points d’accès HTTPS | Image, code, secrets, données et vérification du service | Parties 3–4, Hugging Face |
| Données transactionnelles | DBaaS | Moteur géré, opérations prévues par l’offre | Schéma, droits, sauvegardes complémentaires, restauration | Option de production évaluée |
| Emails de confirmation | SaaS | Traitement et acheminement du message | Destinataire, modèle, opt-in si applicable, gestion des retours | Mailpit local, API HTTPS Resend en Cloud |
| Codes et pipeline | SaaS | Forge Git et exécuteurs hébergés | Règles du dépôt, scripts, permissions et variables | GitHub et GitHub Actions |
| Traitement ponctuel lors d’une campagne | FaaS | Exécution et adaptation par invocation | Code événementiel, métriques et reprise | Perspective pour des tâches agrégées |
| Isolation matérielle dédiée | BMaaS | Serveur physique fourni | OS, stockage, réseau, exploitation | Option écartée pour ce volume |
| Analyse et newsletter | SaaS | Tableau de bord et plateforme de campagne | Consentement, métriques utiles, droits et qualité des données | Perspective, hors prototype |

## Persistance et migration

La partie microservices exige explicitement un fichier JSON ou SQLite par service. Les trois fichiers JSON sont conservés. En local, chaque fichier appartient à un volume nommé et les originaux sont montés en lecture seule comme source d’amorçage. Supabase PostgreSQL serait adapté au journal de commandes et à l’analyse, notamment pour ses transactions, les contraintes et la restauration. L’option A reste facultative. Une migration réelle demanderait un inventaire MySQL, des exports vérifiés et un schéma par service propriétaire, un import testé et une extraction de secours, puis une bascule contrôlée avec comparaison des totaux et des stocks. La démonstration n’utilise aucune donnée réelle du cas d’entreprise.

## Risques à suivre

| Risque | Réponse |
|---|---|
| Redémarrage des Spaces gratuits | Démontrer sur des données de départ, réchauffer les services et prévoir le repli Compose |
| Course de stock | Mutation atomique dans Catalogue et rejeu idempotent d’une réservation |
| Panne lors de l’envoi d’email | Journal persistant, reprise périodique, notifications dédupliquées par événement |
| Fuite d’adresses ou de secrets | Limiter l’accès, ignorer l’état historique côté Git, séparer les secrets de déploiement |
| Perte locale | Copier les volumes pendant l’arrêt des écrivains et vérifier la restauration en environnement séparé |

[Documentation Docker Spaces](https://huggingface.co/docs/hub/en/spaces-sdks-docker) · [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Connexions PostgreSQL Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
