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

Vérifier `http://localhost:8000/products` dans le navigateur. Sur le compte Hugging Face, créer un Space **Docker** distinct par service, sur CPU Basic. Choisir la visibilité publique seulement après accord. Le port public configuré dans chacun des paquets est 7860. Le premier Space, Catalogue, sert aussi de livrable de la partie 3. [Docker Spaces](https://huggingface.co/docs/hub/en/spaces-sdks-docker)

## Trois conteneurs, partie 4

Récupérer l’URL directe `.hf.space` de chaque Space depuis son interface. Les variables indiquées comme **secret** se configurent dans les paramètres Hugging Face du Space correspondant.

| Space | Variables | Secrets |
|---|---|---|
| Catalogue | Valeurs du paquet | `INTERNAL_TOKEN` |
| Notifications | `PUBLIC_DEMO=true`, `MAIL_FROM` | `INTERNAL_TOKEN`, `RESEND_API_KEY` |
| Commandes, avec la boutique | `PUBLIC_DEMO=true`, `CATALOGUE_URL`, `NOTIFICATIONS_URL` | `INTERNAL_TOKEN`, `CHECKOUT_CODE`, `DEMO_RECIPIENT` |

Utiliser le même jeton interne aléatoire sur les trois Spaces et deux valeurs distinctes pour le code de démonstration et le jeton. Les URL interservices sont les origines HTTPS réelles sans barre oblique finale. Pour un essai avec le domaine de test Resend, utiliser un expéditeur accepté tel que `onboarding@resend.dev` et l’adresse de réception autorisée par le compte. L’adresse doit correspondre exactement à `DEMO_RECIPIENT` dans Commandes. Le mode public protège le formulaire de commande par un code partagé et restreint le destinataire. [Envoi via Resend](https://resend.com/docs/api-reference/emails/send-email) · [Réseau et mise en veille des Spaces](https://huggingface.co/docs/hub/en/spaces-overview)

### GitHub Actions

1. Après autorisation, créer ou sélectionner le dépôt GitHub du groupe, examiner les fichiers à envoyer et pousser la branche par défaut. Le dépôt de source et les paquets ne doivent contenir que les données de départ de `seed/`.
2. Créer l’environnement GitHub Actions `hugging-face`, le secret `HF_TOKEN` avec un accès d’écriture aux trois Spaces, et les variables `HF_CATALOGUE_SPACE`, `HF_COMMANDES_SPACE` et `HF_NOTIFICATIONS_SPACE` au format `compte/nom`.
3. Déclencher le workflow **Tests, Docker et Hugging Face** sur la branche par défaut. Il installe les dépendances, exécute les suites, construit les trois images et lance la validation locale sous Compose. Après succès, il prépare par liste d’inclusion un paquet par service, puis téléverse les paquets vers les Spaces précréés.
4. Une fois le premier déploiement validé, définir la variable de dépôt `HF_AUTODEPLOY=true` si le groupe autorise les futurs déploiements automatiques à chaque mise à jour de la branche par défaut.

Pour examiner un paquet en local, lancer `python deploy/package_space.py catalogue CHEMIN_DOSSIER_VIDE` depuis la racine. Le dossier contient le Dockerfile racine du Space et son README SDK. Pour une publication manuelle, copier ce paquet dans le dépôt du Space correspondant avant de pousser, avec le compte du groupe.

### Vérifications et preuves à collecter

- Attendre que les trois builds démarrent. Relever le lien GitHub, l’URL de Catalogue et celle de Commandes et capturer le build réussi.
- Ouvrir `/health` et `/products` sur Catalogue. Ouvrir la boutique sur Commandes. Comparer la route directe `/products/1` avant et après une commande.
- Saisir le code et l’adresse autorisée dans la boutique, vérifier le statut de commande et la réception de l’email. Une première commande peut rester en vérification pendant le réveil d’un Space.
- Capturer l’interface et une preuve de la communication HTTP. Par exemple, relever la réponse de commande et le stock avant/après dans deux onglets ou dans Postman. Si la réception n’est pas immédiate, vérifier les logs de Notifications et son historique avec le jeton interne.
- Renseigner le [registre de soutenance](soutenance.md) avec les URL et les références des captures. Masquer codes, clés, adresses email et en-têtes privés dans les captures.

Le stockage JSON est éphémère sur Hugging Face Docker gratuit. Un réveil après arrêt ou un redéploiement peut repartir des données de départ. Pour une preuve reproductible, préparer la démonstration avant le passage et garder la version Compose avec volumes locaux. [Persistance des Docker Spaces](https://huggingface.co/docs/hub/en/spaces-sdks-docker)
