import json
import subprocess
from pathlib import Path

REF = "kvezuoyaibhhkdzacnxy"
ROOT = Path(__file__).resolve().parents[2]
env_path = ROOT / ".env.local"

pw = ""
if env_path.exists():
    for line in env_path.read_text(encoding="utf-8").splitlines():
        if line.startswith("DB_PASSWORD="):
            pw = line.split("=", 1)[1].strip()

out = subprocess.run(
    f"supabase projects api-keys --project-ref {REF} --output-format json",
    capture_output=True, text=True, timeout=120, shell=True,
)
text = out.stdout + "\n" + out.stderr
start = text.find("[")
data, _ = json.JSONDecoder().raw_decode(text[start:])
print("key entries:", [(d.get("name"), len(d.get("api_key") or d.get("secret") or "")) for d in data])

def pick(*names):
    for d in data:
        if (d.get("name") or "") in names:
            return d.get("api_key") or d.get("secret") or ""
    return ""

anon = pick("anon", "publishable")
svc = pick("service_role", "secret")
dburl = f"postgresql://postgres.{REF}:{pw}@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
lines = [
    f"SUPABASE_URL=https://{REF}.supabase.co",
    f"SUPABASE_ANON_KEY={anon}",
    f"SUPABASE_SERVICE_ROLE_KEY={svc}",
    f"NEXT_PUBLIC_SUPABASE_URL=https://{REF}.supabase.co",
    f"NEXT_PUBLIC_SUPABASE_ANON_KEY={anon}",
    f"DATABASE_URL={dburl}",
    f"DB_PASSWORD={pw}",
]
env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"env rewritten: anon_len={len(anon)} svc_len={len(svc)} pw_len={len(pw)}")
