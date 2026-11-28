"""Publier les paquets de déploiement dans les Spaces Docker précréés."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os

from huggingface_hub import HfApi
from package_space import package

spaces = {"catalogue": os.environ["HF_CATALOGUE_SPACE"]}
if notifications_space := os.environ.get("HF_NOTIFICATIONS_SPACE"):
    spaces["notifications"] = notifications_space
spaces["commandes"] = os.environ["HF_COMMANDES_SPACE"]
if len(set(spaces.values())) != len(spaces) or any(
    len(space.split("/")) != 2 or not all(space.split("/")) for space in spaces.values()
):
    raise ValueError("Les identifiants de Space doivent être distincts et respecter le format compte/nom.")

api = HfApi(token=os.environ["HF_TOKEN"])
for space in spaces.values():
    info = api.space_info(space)
    if info.sdk != "docker":
        raise ValueError(f"Le Space {space} doit utiliser le SDK Docker.")
    visibility = info.visibility or ("private" if info.private else "public")
    if visibility in {"protected", "public"} and os.environ.get("HF_ALLOW_PUBLIC_APP") != "true":
        raise ValueError(f"Confirmez l’accès public à l’application du Space {space} avant le téléversement.")
    if visibility == "public" and os.environ.get("HF_ALLOW_PUBLIC_SOURCE") != "true":
        raise ValueError(f"Confirmez la visibilité de la source du Space {space} avant le téléversement.")

with TemporaryDirectory(prefix="noria-spaces-") as directory:
    for service, space in spaces.items():
        folder = Path(directory) / service
        package(service, folder)
        result = api.upload_folder(repo_id=space, repo_type="space", folder_path=folder,
                                   commit_message="Déployer Atelier Noria · " + os.environ["GITHUB_SHA"][:12])
        print(result.commit_url, flush=True)
