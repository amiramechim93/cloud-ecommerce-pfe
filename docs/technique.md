# Architecture et API

## Flux

Le service Commandes sert le build React et relaie les lectures Catalogue sous `/api/products`. Le navigateur utilise une seule origine. Catalogue et Notifications restent des processus et des conteneurs distincts. En local, le réseau Compose résout leurs noms de services. Dans le prototype public prévu, les échanges passent par les URL HTTPS des Spaces.

| Service | Méthode et route | Résultat |
|---|---|---|
| Tous | `GET /health` | 200 si le stockage est lisible, 503 sinon |
| Catalogue | `GET /products?q=…&category=…` | Tableau filtré, recherche insensible aux accents. Avec `page` ou `limit`, objet `items,total,page,limit` |
| Catalogue | `GET /products/:id` | Produit avec description quand elle est disponible, ou 404 |
| Catalogue | `GET /products/:id/availability?quantity=2` | `productId,available,stock` |
| Catalogue | `POST /internal/reservations` | Réservation multiarticle et décrément ensemble, puis instantané des prix. Jeton interne requis |
| Commandes | `GET /orders` | Historique global, réservé en mode public |
| Commandes | `GET /orders/:id` | Détail et statut, clé de commande exigée en mode public sauf accès interne |
| Commandes | `POST /orders` | Crée, rejoue ou met en attente une commande |
| Commandes | `GET /api/config` | Indique si le code de démonstration est requis |
| Notifications | `POST /notify` | Jeton interne requis. `201` à l’enregistrement, `200` au rejeu et `409` si le même événement est rejoué avec un contenu différent |
| Notifications | `GET /notifications` | Historique sans le champ destinataire, protégé sur Render, sur Spaces et en mode public |
| Notifications | `POST /notifications` | Alias historique, soumis à la même protection que l’historique |

`/api/orders` et `/api/orders/:id` reprennent le contrat des routes Commandes. La même origine est utilisée pour le frontend. Il n’est pas nécessaire d’ouvrir CORS en local ou sur le Space vitrine.

### Créer une commande

```http
POST /api/orders
Content-Type: application/json
Idempotency-Key: 300c41324b0d41f0ad42480f54101d7d

{"items":[{"productId":1,"quantity":2},{"productId":2,"quantity":1}],"email":"jury@example.test"}
```

La clé d’exemple est illustrative. Générer une valeur aléatoire de 32 caractères hexadécimaux pour chaque nouveau panier. Réutiliser cette clé si le résultat du premier envoi est inconnu. En mode public envoyer aussi `X-Checkout-Code` et utiliser l’adresse de démonstration autorisée. Lire une commande publique avec `X-Order-Key` contenant la valeur retournée au client. L’ancien corps `{"productId":1,"quantity":2}` reste accepté en local et produit une notification d’historique en l’absence d’adresse.

| Code | Signification |
|---|---|
| 201 | Commande enregistrée ou événement enregistré |
| 200 | Lecture ou rejeu reconnu |
| 202 | Commande journalisée, confirmation de stock en attente |
| 400 / 413 | Entrée invalide ou corps trop volumineux |
| 403 | Accès de démonstration ou interservice non valide |
| 404 | Produit ou commande introuvable |
| 409 | Stock insuffisant ou clé réutilisée avec un autre contenu |
| 503 | Dépendance temporairement inaccessible ou contrôle de santé en échec |

### Envoyer une notification

`POST /notify` reçoit `eventId` (UUID stable entre les tentatives), `orderId`, `message` et `email` avec l’en-tête `X-Internal-Token`. La réponse confirme l’enregistrement durable dans le volume local. Le statut `pending` correspond à un envoi en attente, `sent` à un message accepté par le relais, `suppressed` à un destinataire exclu par la configuration Resend et `history-only` à une commande historique sans email. Les échecs d’envoi renseignent `failedAttempts` et `retryAt`. Les journaux indiquent l’identifiant et le nombre de tentatives sans contenir les adresses, le corps du message ni les identifiants du relais.

## Parcours et reprise

```mermaid
sequenceDiagram
    actor Client
    participant Web as React / Commandes
    participant C as Catalogue
    participant N as Notifications
    participant M as Mailpit ou API email
    Client->>Web: POST /api/orders + clé
    Note over Web: Écrit Pending dans orders.json
    Web->>C: POST /internal/reservations
    alt Stock disponible
        Note over C: Écrit stock et réservation atomiquement
        C-->>Web: Articles et prix de référence
        Note over Web: Écrit Confirmed et notification à transmettre
        Web-->>Client: 201 et détail
        Web->>N: POST /notify + identifiant stable
        Note over N: Enregistre puis expédie
        N->>M: Email de confirmation
    else Stock insuffisant
        C-->>Web: 409
        Web-->>Client: 409
    else Dépendance indisponible
        Web-->>Client: 202 et détail Pending
        Note over Web: Le service reprend la réservation en arrière-plan
    end
    Client->>Web: GET /api/orders/:id
```

Catalogue modifie stocks et réservations au cours de la même écriture, sans point d’attente intermédiaire. Le fichier temporaire est renommé dans le même volume. Une réservation confirmée mais dont la réponse a été perdue restitue les prix et quantités du premier passage. Commandes vérifie toutes les 3,5 secondes les confirmations qui restent à transmettre. Une panne de Notifications laisse la commande confirmée et le stock réservé. Notifications persiste l’événement avant l’envoi et vérifie sa file toutes les 5 secondes, avec un délai de reprise progressif plafonné à cinq minutes. L’API de messagerie HTTPS reçoit un en-tête d’idempotence. SMTP ne garantit pas l’envoi unique si le processus s’arrête après acceptation du message et avant l’écriture du statut.

En production, passer à un stockage transactionnel avant de lancer plusieurs répliques. En l’état, prévoir un seul processus écrivain par fichier et une surveillance des tâches en attente. Le fichier JSON croît avec l’activité et les redémarrages du Cloud gratuit peuvent effacer l’état. L’application est une démonstration sans paiement, compte client, annulation, expédition ni administration. Le choix de ces fonctions dépend d’un périmètre de production ultérieur.

## Modèle et cas d’utilisation

```mermaid
classDiagram
    class Produit {
      id
      name
      category
      description
      price
      stock
    }
    class Reservation {
      id
      items
    }
    class Commande {
      id
      eventId
      status
      items
      total
      createdAt
    }
    class Notification {
      id
      eventId
      orderId
      message
      delivery
    }
    Reservation ..> Produit : instantané du prix
    Commande ..> Reservation : identifiant commun
    Notification ..> Commande : identifiant et événement
```

```mermaid
flowchart LR
    Client((Client)) --> Parcourir[Rechercher et consulter]
    Client --> Panier[Gérer le panier]
    Client --> Passer[Passer une commande]
    Client --> Suivi[Consulter ses commandes]
    Passer --> Stock[Vérifier et réserver le stock]
    Passer --> Email[Recevoir une confirmation]
    Exploitant((Exploitant)) --> Controle[Vérifier santé et journaux]
```

Ces relations sont logiques. Les données des trois services ne sont ni jointes ni écrites directement par un autre service.

## Sauvegarde locale et restauration

Les trois volumes appartiennent au projet Compose. Les fichiers d’origine pointés dans `.env` sont copiés une seule fois dans des volumes neufs et restent en lecture seule. Le fichier historique `orders-backup.json` reste séparé. Pour conserver un instantané cohérent lors d’une démonstration, suspendre les écritures avec un arrêt des trois services, copier leurs fichiers et redémarrer. Depuis PowerShell.

```powershell
New-Item -ItemType Directory -Force .runtime/sauvegarde
docker compose -p atelier-noria stop commandes notifications catalogue
docker compose -p atelier-noria cp catalogue:/app/data/products.json .runtime/sauvegarde/products.json
docker compose -p atelier-noria cp commandes:/app/data/orders.json .runtime/sauvegarde/orders.json
docker compose -p atelier-noria cp notifications:/app/data/notifications.json .runtime/sauvegarde/notifications.json
docker compose -p atelier-noria start catalogue notifications commandes
```

Restaurer dans un projet et des volumes neufs, sur des ports libres, avec les trois variables `*_SEED_FILE` pointant vers les copies. Vérifier les identifiants, le nombre de commandes, les stocks et un parcours de test avant toute bascule. Garder les instantanés hors du dépôt Git.
