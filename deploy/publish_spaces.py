"""Publier un paquet de déploiement dans chacun des trois Spaces précréés."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os

from huggingface_hub import HfApi
from package_space import package

spaces = {service: os.environ["HF_" + service.upper() + "_SPACE"]
          for service in ("catalogue", "notifications", "commandes")}
if len(set(spaces.values())) != len(spaces) or any(
    len(space.split("/")) != 2 or not all(space.split("/")) for space in spaces.values()
):
    raise ValueError("Trois identifiants de Space distincts sont requis, au format compte/nom.")

api = HfApi(token=os.environ["HF_TOKEN"])
for space in spaces.values():
    api.space_info(space)

with TemporaryDirectory(prefix="noria-spaces-") as directory:
    for service, space in spaces.items():
        folder = Path(directory) / service
        package(service, folder)
        result = api.upload_folder(repo_id=space, repo_type="space", folder_path=folder,
                                   commit_message="Déployer Atelier Noria · " + os.environ["GITHUB_SHA"][:12])
        print(result.commit_url, flush=True)
