"""Préparer une archive de déploiement par service, sans état local."""
from pathlib import Path
import argparse
import shutil

ROOT = Path(__file__).resolve().parents[1]
SERVICES = {"catalogue": "products", "commandes": "orders", "notifications": "notifications"}


def package(service, target):
    target.mkdir(parents=True, exist_ok=True)
    if any(target.iterdir()):
        raise ValueError("Le dossier de destination doit être vide.")

    def copy(relative, destination=None):
        source = ROOT / relative
        output = target / (destination or relative)
        output.parent.mkdir(parents=True, exist_ok=True)
        if source.is_dir():
            shutil.copytree(source, output, ignore=shutil.ignore_patterns("*.test.js"))
        else:
            shutil.copy2(source, output)

    copy(f"{service}/Dockerfile", "Dockerfile")
    copy(".dockerignore")
    copy("shared")
    copy(f"seed/{SERVICES[service]}.json")
    for source in sorted((ROOT / service).glob("*.js")):
        copy(source.relative_to(ROOT))
    for filename in ("package.json", "package-lock.json"):
        copy(f"{service}/{filename}")
    if service == "commandes":
        for filename in ("package.json", "package-lock.json", "index.html", "vite.config.js", "src", "public"):
            copy(f"frontend/{filename}")

    with (target / "Dockerfile").open("a", encoding="utf-8") as docker:
        docker.write("\nENV PORT=7860\nEXPOSE 7860\n")
    (target / "README.md").write_text(
        f"---\ntitle: Atelier Noria {service.capitalize()}\nsdk: docker\napp_port: 7860\n---\n"
        f"\nService {service} du prototype universitaire Atelier Noria.\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("service", choices=SERVICES)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    package(args.service, args.destination.resolve())
