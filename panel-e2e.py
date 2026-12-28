"""Exercise five distinct GGUF files through the real whiteboard and llama.cpp."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.request

if len(sys.argv) != 6:
    sys.exit("Supply five ChatML GGUF paths in product, architecture, UX, QA, critic order")
paths = [Path(p).resolve(strict=True) for p in sys.argv[1:]]
hashes = []
for path in paths:
    with path.open("rb") as file:
        if file.read(4) != b"GGUF":
            sys.exit(f"Invalid GGUF header in {path.name}")
        file.seek(0)
        hashes.append(hashlib.file_digest(file, "sha256").hexdigest())
if len(set(hashes)) != 5:
    sys.exit("Duplicate model contents")
aliases = [f"review-{h[:12]}" for h in hashes]
for name, alias, h in zip(paths, aliases, hashes):
    print(name.name, alias, h, flush=True)

url = "http://127.0.0.1:3889/v1"
models = [
    dict(model=str(path), model_alias=alias, n_ctx=4096, n_threads=3,
         n_threads_batch=3, chat_format="chatml", seed=42, verbose=False)
    for path, alias in zip(paths, aliases)
]
with tempfile.TemporaryDirectory() as temp:
    config = Path(temp) / "settings.json"
    config.write_text(json.dumps(dict(host="127.0.0.1", port=3889, models=models)))
    env = dict(os.environ, HOST="127.0.0.1", PORT="3889", CONFIG_FILE=str(config),
               OPENAI_BASE_URL=url, MOLI_REVIEW_MODELS=",".join(aliases),
               MOLI_TEST_MODEL=aliases[0])
    server = subprocess.Popen([sys.executable, "-m", "llama_cpp.server",
                               "--config_file", str(config)], env=env)
    try:
        for _ in range(120):
            if server.poll() is not None:
                sys.exit("Local inference process exited")
            try:
                with urllib.request.urlopen(url + "/models", timeout=2) as response:
                    ids = {item["id"] for item in json.load(response)["data"]}
                if ids != set(aliases):
                    sys.exit("Wrong local model registry")
                break
            except OSError:
                time.sleep(.5)
        else:
            sys.exit("Local inference startup timed out")
        subprocess.run(["node", "model-e2e.js"], env=env, check=True)
    finally:
        server.terminate()
        try:
            server.wait(timeout=15)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()
