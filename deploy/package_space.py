"""Préparer une archive de déploiement par service, sans état local."""
from pathlib import Path
import argparse
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
SERVICES = {"catalogue": "products", "commandes": "orders", "notifications": "notifications"}
SPACE_PORT = 7860


def package(service, target):
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise ValueError("Le dossier de destination doit être vide.")

    def copy(relative, destination=None):
        source = ROOT / relative
        output = target / (destination or relative)
        output.parent.mkdir(parents=True, exist_ok=True)
        if source.is_symlink() or not source.is_file():
            raise ValueError(f"Fichier de déploiement invalide : {relative}")
        shutil.copy2(source, output)

    copy(f"{service}/Dockerfile", "Dockerfile")
    if service == "notifications":
        for filename in (".dockerignore", "package.json", "package-lock.json", "app.js",
                         "mailer.js", "runtime.js", "seed/notifications.json"):
            copy(f"notifications/{filename}", filename)
    else:
        copy(".dockerignore")
        copy("shared/service.js")
        copy("shared/postgres.js")
        copy(f"seed/{SERVICES[service]}.json")
        for filename in ("package.json", "package-lock.json", "app.js", "storage.js"):
            copy(f"{service}/{filename}")
    if service == "commandes":
        copy("commandes/order.js")
        for filename in ("package.json", "package-lock.json", "index.html", "vite.config.js",
                         "src/main.jsx", "src/shop.js", "src/style.css"):
            copy(f"frontend/{filename}")
        for asset in ("hero", "savon", "huile", "creme"):
            copy(f"frontend/public/images/{asset}.webp")

    dockerfile = target / "Dockerfile"
    contents, count = re.subn(r"^ARG APP_PORT=\d+$", f"ARG APP_PORT={SPACE_PORT}",
                              dockerfile.read_text(encoding="utf-8"), flags=re.MULTILINE)
    if count != 1:
        raise ValueError("Le Dockerfile doit déclarer APP_PORT une seule fois.")
    dockerfile.write_text(contents.rstrip() + "\nENV SPACE_DEPLOYMENT=true\n", encoding="utf-8")
    (target / "README.md").write_text(
        f"---\ntitle: Atelier Noria {service.capitalize()}\nsdk: docker\napp_port: {SPACE_PORT}\n---\n"
        f"\nService {service} du prototype universitaire Atelier Noria.\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("service", choices=SERVICES)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    package(args.service, args.destination.resolve())
