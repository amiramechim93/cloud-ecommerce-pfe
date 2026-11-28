# Préparer la démonstration Cloud

Le code est hébergé dans le [dépôt GitHub privé du projet](https://github.com/amiramechim93/cloud-ecommerce-pfe). Les déploiements publics exigent un compte et l’accord du groupe. Les URL des services, les captures et l’IP de la VM doivent provenir de ressources réellement créées.

## Oracle Cloud, partie 2

1. Dans le compte Oracle Cloud du groupe, ouvrir **Compute** puis **Instances** dans la région principale. Vérifier l’étiquette **Always Free** et la capacité avant de lancer.
2. Choisir Ubuntu 22.04 ARM et `VM.Standard.A1.Flex` avec **2 OCPU et 12 Go**. Associer une clé SSH publique et une adresse IPv4 publique. Restreindre TCP 22 dans les règles réseau à l’adresse IP du poste qui fera la démonstration.
3. Se connecter via `ssh -i CHEMIN_CLE_PRIVEE ubuntu@ADRESSE_DE_LA_VM` et vérifier `uname -m`, qui doit afficher `aarch64`.
4. Installer et vérifier Docker.

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io
sudo systemctl enable --now docker
docker --version
sudo docker run hello-world
sudo docker ps
```

Capturer l’instance active dans la console et le terminal avec `docker --version` et `sudo docker ps`. Reporter l’IP publique dans le dossier remis au jury. En cas de saturation A1, réessayer dans un autre domaine de disponibilité de la région principale, si la région le permet. Vérifier que l’allocation reste dans les quotas gratuits. [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

## Conteneur autonome, partie 3

Catalogue fournit l’API REST Express du conteneur autonome. Le Dockerfile se construit depuis la racine du dépôt.

```powershell
docker build -f catalogue/Dockerfile -t noria-catalogue .
docker run --rm -e PORT=8000 -p 127.0.0.1:8000:8000 noria-catalogue
```

Vérifier `http://localhost:8000/products` dans le navigateur. Sur un compte Hugging Face déjà éligible, créer un Space **Docker** distinct par service, sur CPU Basic. Hugging Face exige un abonnement pour créer un Space Docker, même sur CPU Basic sans coût horaire. Si le groupe n’a pas de compte éligible, soumettre ce changement de conditions à l’enseignant. Render gratuit est prévu par le sujet pour la partie 4. L’utiliser pour la partie 3 suppose une dérogation. [Docker Spaces](https://huggingface.co/docs/hub/en/spaces-sdks-docker) · [Conditions de création](https://huggingface.co/docs/huggingface_hub/guides/manage-spaces) · [Offre gratuite Render](https://render.com/docs/free)

Les paquets Space configurent `sdk: docker`, `app_port: 7860` et un seul port d’écoute dans chaque image. Les Dockerfiles d’origine gardent les ports locaux 3001, 3002 et 3003 par défaut. Le premier Space, Catalogue, sert de livrable pour la partie 3 et compte aussi parmi les deux services de la partie 4 qu’il faut rendre accessibles publiquement.

Commencer par créer les Spaces Catalogue et Commandes en visibilité privée. Après accord explicite, choisir **Protected** pour partager l’application tout en réservant le code aux personnes autorisées. Choisir **Public** seulement si la publication du code du Space est également autorisée. Ces décisions sont distinctes de la visibilité du dépôt GitHub. [Visibilité des Spaces](https://huggingface.co/docs/hub/spaces-overview#space-visibility)

## Trois conteneurs, partie 4

Récupérer l’URL directe `.hf.space` de chaque Space depuis son interface. Les variables indiquées comme **secret** se configurent dans les paramètres Hugging Face du Space correspondant.

| Space | Variables | Secrets |
|---|---|---|
| Catalogue | Valeurs du paquet | `INTERNAL_TOKEN` |
| Notifications | `MAIL_FROM` | `INTERNAL_TOKEN`, `RESEND_API_KEY` |
| Commandes, avec la boutique | `CATALOGUE_URL`, puis `NOTIFICATIONS_URL` quand le service est disponible | `INTERNAL_TOKEN`, `CHECKOUT_CODE`, `DEMO_RECIPIENT` |

Utiliser le même jeton interne aléatoire sur les services et deux valeurs distinctes pour le code de démonstration et le jeton. Renseigner les origines HTTPS accessibles depuis Commandes, sans identifiants ni chemin. Le paquet Space active le mode de démonstration même si `PUBLIC_DEMO` est absent. Les réservations et les notifications exigent le jeton interne. L’historique global des commandes est réservé et le détail exige une clé propre à la commande ou le jeton interne.

Les deux premiers Spaces permettent de vérifier le parcours de réservation. Tant que `NOTIFICATIONS_URL` est absent, l’événement d’envoi reste en attente dans le stockage de Commandes. Pour valider aussi le courriel Cloud, préparer le troisième Space Notifications et configurer Resend. Pour un essai avec son domaine de test, utiliser un expéditeur accepté tel que `onboarding@resend.dev` et l’adresse autorisée par le compte. Elle doit correspondre exactement à `DEMO_RECIPIENT`. Si l’activation du troisième Space redémarre Commandes, vérifier l’envoi avec une nouvelle commande de test, compte tenu du stockage éphémère. [Envoi via Resend](https://resend.com/docs/api-reference/emails/send-email) · [Réseau des Spaces](https://huggingface.co/docs/hub/spaces-overview)

### GitHub Actions

1. Vérifier que la branche `main` du dépôt privé du groupe contient le commit à déployer. Le dépôt de source et les paquets contiennent les données de départ de `seed/`.
2. Créer l’environnement GitHub Actions `hugging-face`, le secret `HF_TOKEN` avec accès d’écriture aux Spaces ciblés, et les variables `HF_CATALOGUE_SPACE` et `HF_COMMANDES_SPACE` au format `compte/nom`. Ajouter `HF_NOTIFICATIONS_SPACE` pour le troisième service. Le téléversement vers des Spaces dont l’application est déjà accessible publiquement demande `HF_ALLOW_PUBLIC_APP=true`. Un Space à source publique demande aussi `HF_ALLOW_PUBLIC_SOURCE=true`. Renseigner ces variables seulement après accord explicite.
3. Déclencher le workflow **Tests, Docker et Hugging Face** sur la branche par défaut. Il construit et teste la pile Compose, puis crée un paquet par Space à partir d’une liste de fichiers autorisés et l’envoie vers les Spaces précréés. Le workflow ne change pas leur visibilité.
4. Une fois le premier déploiement validé, définir la variable de dépôt `HF_AUTODEPLOY=true` si le groupe autorise les futurs déploiements automatiques à chaque mise à jour de la branche par défaut.

Pour examiner un paquet en local, lancer `python deploy/package_space.py catalogue CHEMIN_DOSSIER_VIDE` depuis la racine. Le dossier contient le Dockerfile racine du Space et son README SDK. Pour une publication manuelle, copier ce paquet dans le dépôt du Space correspondant avant de pousser, avec le compte du groupe.

### Vérifications et preuves à collecter

- Attendre que les trois builds démarrent. Relever le lien GitHub, l’URL de Catalogue et celle de Commandes et capturer le build réussi.
- Ouvrir `/health` et `/products` sur Catalogue. Ouvrir la boutique sur Commandes. Comparer la route directe `/products/1` avant et après une commande.
- Saisir le code et l’adresse autorisée dans la boutique, vérifier le statut de commande et la réception de l’email. Une première commande peut rester en vérification pendant le réveil d’un Space.
- Capturer l’interface et une preuve de la communication HTTP. Par exemple, relever la réponse de commande et le stock avant/après dans deux onglets ou dans Postman. Si la réception n’est pas immédiate, vérifier les logs de Notifications et son historique avec le jeton interne.
- Renseigner le [registre de soutenance](soutenance.md) avec les URL et les références des captures. Masquer codes, clés, adresses email et en-têtes privés dans les captures.

Le stockage JSON est éphémère sur Hugging Face Docker gratuit. Un réveil après arrêt ou un redéploiement peut repartir des données de départ. Pour une preuve reproductible, préparer la démonstration avant le passage et garder la version Compose avec volumes locaux. [Persistance des Docker Spaces](https://huggingface.co/docs/hub/en/spaces-sdks-docker)

## Frontend React indépendant sur Render

Le navigateur demande `/api/products`, `/api/products/:id`, `/api/config`, puis `POST /api/orders` et `GET /api/orders/:id`. En Compose, Commandes sert les fichiers React et traite ces routes. En développement Vite, le proxy conserve le chemin et reprend le port hôte `ORDERS_PORT` du `.env` racine. Avec l’option ci-dessous, il utilise Render et envoie le nom d’hôte attendu par le serveur HTTPS.

```powershell
$env:VITE_API_PROXY = 'https://cloud-ecommerce-commandes.onrender.com'
npm run dev --prefix frontend
```

Le navigateur appelle une seule origine. Commandes relaie les lectures vers Catalogue et porte seul le jeton d’accès aux réservations et notifications. Les images de la boutique sont des ressources React. Noms, catégories, prix, stocks et descriptions affichées proviennent de Catalogue. Si une version de Catalogue renvoie encore un produit sans description, React indique que la description est indisponible.

Sur Render, créer un **Static Site** après accord pour la publication, avec les champs suivants. Le site sert le build React et Render relaie l’API. Catalogue et Commandes restent des services distincts.

| Champ | Valeur |
|---|---|
| Source | Git Provider, connecter le dépôt privé `amiramechim93/cloud-ecommerce-pfe` |
| Branche | Branche autorisée contenant l’intégration frontend |
| Root Directory | `frontend` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |
| Environment | `NODE_VERSION=22.16.0`. Aucune variable métier ni jeton côté frontend. |

Dans **Redirects/Rewrites**, ajouter une règle **Rewrite**, source `/api/*`, destination `https://cloud-ecommerce-commandes.onrender.com/api/*`. Elle conserve méthodes, corps, paramètres et en-têtes nécessaires aux commandes. Le navigateur garde l’origine du site, sans configuration CORS dédiée. Les pages React utilisent des fragments tels que `/#/catalogue`, qui ne demandent pas de réécriture générale vers `index.html`. [Sites statiques Render](https://render.com/docs/static-sites) · [Réécritures Render](https://render.com/docs/redirects-rewrites) · [Proxy de requêtes sur Render](https://render.com/articles/how-to-proxy-analytics-through-your-own-domain)

### Vérifications et captures

| URL ou parcours | Preuve à conserver |
|---|---|
| `https://cloud-ecommerce-catalogue.onrender.com/products` | JSON des trois produits dans le navigateur |
| `https://cloud-ecommerce-commandes.onrender.com/api/products` | Même catalogue lu en passant par Commandes |
| `https://cloud-ecommerce-commandes.onrender.com/orders/1` | Commande confirmée si encore présente. Utiliser l’accès autorisé si le mode de démonstration est activé. |
| URL du Static Site à renseigner après déploiement | Build Render, catalogue sur ordinateur et mobile, puis requête `/api/products` sur le domaine du frontend |
| Vérification de bout en bout | Statut de la commande et stock avant/après. Conserver le courriel Mailpit pour le test local et une preuve distincte si Notifications est déployé. |

Les données de démonstration JSON des services Render Free sont éphémères. Documenter l’URL, la date et le stock observé lors de chaque capture. Masquer codes, clés de commande et jetons. Render est une option du sujet pour la partie 4. La partie 3 demande toujours un Space Docker Hugging Face. [Stockage Render Free](https://render.com/docs/free#local-files-lost-on-redeploy)

## Notifications sur Render et envoi réel

En local, Compose utilise Mailpit sur `mailpit:1025` et conserve les événements dans le volume `notifications-data`. La boîte est accessible sur `http://localhost:8025` avec les ports par défaut. Pour un relais SMTP réel, renseigner ces variables uniquement dans l’environnement de Notifications. Compose les lit dans `.env`, qui est ignoré par Git. [Configuration SMTP Nodemailer](https://nodemailer.com/smtp)

| Variable | Valeur pour un relais réel |
|---|---|
| `SMTP_HOST` | Hôte SMTP fourni par le prestataire |
| `SMTP_PORT` | `587` pour STARTTLS, ou `465` pour TLS direct selon le prestataire |
| `SMTP_SECURE` | `false` pour STARTTLS, `true` pour TLS direct |
| `SMTP_REQUIRE_TLS` | `true` en mode STARTTLS |
| `SMTP_USER`, `SMTP_PASS` | Identifiants du relais SMTP, à définir ensemble |
| `MAIL_FROM` | Adresse expéditrice autorisée par le prestataire |

Render Free bloque les sorties SMTP sur les ports `25`, `465` et `587`. Le transport HTTPS est compatible avec ce profil. `MAIL_TRANSPORT=smtp` sélectionne le relais SMTP, `MAIL_TRANSPORT=resend` sélectionne HTTPS et `MAIL_TRANSPORT=auto` donne la priorité à Resend quand sa clé est présente. Renseigner la clé uniquement dans les secrets d’environnement de Notifications. [Limites Render Free](https://render.com/docs/free#other-limitations) · [API Resend](https://resend.com/docs/api-reference/emails/send-email)

### Test local Resend sans domaine

Dans le `.env` local à la racine du dépôt, coller la clé après `RESEND_API_KEY=` et renseigner `RESEND_TEST_RECIPIENT` avec l’adresse Gmail associée au compte Resend. Utiliser `MAIL_FROM='Atelier Noria <onboarding@resend.dev>'`. La clé est transmise uniquement à Notifications. Garder `MAIL_TRANSPORT=smtp` et `RESEND_SEND_ENABLED=false` pendant les vérifications avec Mailpit.

Après accord pour un envoi réel, définir `MAIL_TRANSPORT=resend` et `RESEND_SEND_ENABLED=true`, puis recréer uniquement le conteneur Notifications. Les événements en attente destinés au Gmail configuré peuvent alors partir. Les autres destinataires sont marqués `suppressed` sans appel HTTPS. Utiliser le Gmail associé au compte dans la commande de démonstration. Resend vérifie cette association côté serveur. [Restriction du domaine de test](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)

### Création du Web Service Notifications

Après autorisation du push et du déploiement, connecter le dépôt privé à Render via **New → Web Service → Git Provider**. Choisir une branche publiée contenant aussi le filtrage Gmail et le commutateur d’envoi Resend. `notifications-finalisation` est la branche de préparation.

| Champ Render | Valeur |
|---|---|
| Name | `cloud-ecommerce-notifications` si le nom est disponible |
| Repository | `amiramechim93/cloud-ecommerce-pfe` |
| Branch | `notifications-finalisation`, une fois la branche publiée |
| Runtime / Instance Type | `Docker` / `Free` |
| Root Directory | `notifications` |
| Dockerfile Path / Docker Build Context Directory | `./Dockerfile` / `.` |
| Docker Command | Laisser vide |
| Health Check Path | `/health` |
| Auto-Deploy | `Off` pour appliquer les mises à jour sur décision explicite |

| Variable de Notifications | Valeur |
|---|---|
| `PORT`, `APP_PORT` | `10000` |
| `MAIL_TRANSPORT` | `resend` |
| `MAIL_FROM` | `Atelier Noria <onboarding@resend.dev>` sans guillemets dans Render |
| `RESEND_TEST_RECIPIENT` | Gmail associé au compte Resend |
| `RESEND_API_KEY` | Clé Resend dans la configuration d’environnement de Notifications |
| `INTERNAL_TOKEN` | Même jeton fort que celui déjà utilisé par Commandes et Catalogue. Réutiliser le groupe d’environnement commun s’il est déjà lié aux services. |
| `RESEND_SEND_ENABLED` | `false` pendant le contrôle initial. `true` après accord pour le premier test public. |

Le Dockerfile utilise `notifications/` comme contexte autonome. L’image amorce un stockage vide à partir de `notifications/seed/notifications.json` et écrit dans `/app/data`. Laisser `SEED_FILE`, `DATA_DIR` et les variables SMTP sans surcharge. `/health` vérifie le stockage. Les routes `/notify` et `/notifications` exigent le jeton interne sur Render. [Docker sur Render](https://render.com/docs/docker) · [Variables Render](https://render.com/docs/configure-environment-variables)

Vérifier d’abord la nouvelle URL de Notifications et sa route `/health`. Après accord pour modifier Commandes, renseigner seulement `NOTIFICATIONS_URL` avec l’origine HTTPS réelle de Notifications, sans chemin, et vérifier que son `INTERNAL_TOKEN` correspond à celui de Notifications. Garder la clé Resend dans Notifications. Les versions de Commandes qui connaissent déjà `NOTIFICATIONS_URL` peuvent appliquer cette variable via **Save and deploy** avec leur image existante. Cette opération redéploie Commandes et peut effacer son JSON sur Render Free. Si l’historique public doit rester intact, différer ce branchement jusqu’à ce qu’une sauvegarde ou un stockage persistant soit disponible. [Application des variables](https://render.com/docs/configure-environment-variables) · [Stockage Render Free](https://render.com/docs/free#local-files-lost-on-redeploy)

Une fois l’envoi autorisé et le câblage vérifié, utiliser une seule commande de démonstration avec le Gmail configuré et contrôler le statut `sent` dans l’historique protégé ainsi que la réception dans la boîte. Le stockage local de Docker Compose reste persistant via les volumes nommés.
