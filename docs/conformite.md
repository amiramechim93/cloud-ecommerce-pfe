# Matrice de conformité

Référence documentaire « Mini projet cloud », cinq pages. Les choix spécifiques des parties 2 et 3 priment sur les alternatives du tableau de présentation.

| Exigence PDF | Priorité | Solution technique | Fichiers concernés | Statut | Test ou preuve |
|---|---|---|---|---|---|
| P. 2, diagnostic et modèles Cloud | Obligatoire | Dossier de recommandation | `docs/recommandation.md` | Livré | Diagnostic, modèles de déploiement, modèles de service et responsabilités |
| P. 2–3, VM Oracle A1 ARM, Ubuntu 22.04, 2 OCPU, 12 Go | Obligatoire | Runbook OCI | `docs/cloud.md` | Accès et autorisation requis | Instance active, IP, SSH, Docker et captures |
| P. 3–4, application Docker sur Hugging Face | Obligatoire | Publier Catalogue en SDK Docker | `catalogue/Dockerfile`, `deploy/` | Image testée en local, publication à autoriser | Port 8000, trois produits. Lien GitHub, URL et captures à recueillir |
| P. 4–5, trois services REST et stockage séparé | Obligatoire | Express et un état JSON par service | `catalogue/`, `commandes/`, `notifications/` | Validé en local | Contrats HTTP, volumes distincts, stock concurrent et reprise après redémarrage |
| P. 4, email de confirmation via `POST /notify` | Obligatoire | SMTP local, API HTTPS en Cloud | `notifications/` | Validé avec Mailpit en local | Message reçu, envoi via Resend à vérifier après configuration du compte |
| P. 5, deux services publics au minimum et communication HTTP | Obligatoire | Catalogue et Commandes sur Render | `docs/cloud.md`, `docs/soutenance.md` | Deux services publics vérifiés. Captures à recueillir | [Catalogue](https://cloud-ecommerce-catalogue.onrender.com/products) et [Catalogue via Commandes](https://cloud-ecommerce-commandes.onrender.com/api/products) renvoient les mêmes produits. Commande confirmée et stock observé à 49 |
| P. 5, schéma image ou PDF et documentation | Obligatoire | Diagramme PNG et source Draw.io | `docs/architecture.png`, `docs/architecture.drawio`, `docs/technique.md` | Livré | Vérification du schéma par rapport aux routes et au réseau Compose |
| P. 5, base Cloud | Bonus A | JSON conservé conformément à la partie 4 | `docs/recommandation.md` | Hors périmètre du prototype | Sans objet |
| P. 5, orchestration Compose | Bonus B | Trois images et volumes indépendants | `docker-compose.yml` | Validé en local | Services sains et test du parcours complet |
| P. 5, CI/CD | Bonus C | GitHub Actions, tests, images et publication conditionnelle | `.github/workflows/` | Validation GitHub réussie, déploiement Cloud en attente | [Exécution de validation réussie](https://github.com/amiramechim93/cloud-ecommerce-pfe/actions/runs/46151655912) |

## Audit et plan

Le dépôt initial contient trois API Express et des fichiers JSON, avec deux commandes, une notification et trois produits. Le fichier de sauvegarde des commandes est conservé. Le frontend annoncé n’est pas présent dans ce checkout. Le stock est lu mais jamais décrémenté et un échec d’envoi de notification reste sans nouvelle tentative. Les services existants tournent sur les ports 3001 à 3003.

1. Préserver les JSON en les utilisant comme sources en lecture seule à l’initialisation de volumes indépendants.
2. Consolider les contrats Express. Enregistrer les réservations de stock et les reprises de commandes dans les fichiers des services propriétaires.
3. Relier le frontend React aux API et envoyer les confirmations via Mailpit pour la démonstration locale.
4. Construire et tester dans un projet Compose isolé pour préserver les conteneurs existants.
5. Livrer le dossier stratégique, le scénario de soutenance et la configuration GitHub Actions et Hugging Face. Les preuves publiques nécessitent les comptes et l’autorisation du groupe.
