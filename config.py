"""Validated server settings. Never put secrets in client data."""
import json, os, math
from pathlib import Path
ROOT=Path(__file__).resolve().parent
DEFAULTS=dict(max_players=32, max_ip=8, ws_rate=25, ws_burst=40, auth_age=600, blueprint_gold=5, xp_multiplier=1.0, gold_multiplier=1.0, treasury_daily_limit=10, save_seconds=3)
def load():
    settings=DEFAULTS.copy()
    if os.getenv("HEART_CONFIG"):
        overrides=json.loads(Path(os.environ["HEART_CONFIG"]).read_text())
        if not isinstance(overrides,dict) or set(overrides)-set(settings):raise ValueError("Unknown configuration option")
        settings.update(overrides)
    for k,v in DEFAULTS.items():
        raw=os.getenv("HEART_"+k.upper())
        if raw is not None:settings[k]=type(v)(raw)
        n=settings[k]
        if type(n) not in (int,float) or not math.isfinite(n) or not 0<n<=86400 or (type(v)==int and type(n)!=int):raise ValueError("Invalid setting: "+k)
    limits={"max_players":(1,128),"max_ip":(1,128),"ws_rate":(12,120),"ws_burst":(16,256),"auth_age":(30,86400),"blueprint_gold":(1,1000),"xp_multiplier":(.1,10),"gold_multiplier":(.1,10),"treasury_daily_limit":(1,999),"save_seconds":(1,60)}
    for k,(lo,hi) in limits.items():
        if not lo<=settings[k]<=hi:raise ValueError("Setting out of range: "+k)
    return settings
CONFIG=load()
DATA=json.loads((ROOT/"server_data.json").read_text(encoding="utf-8"))
if len(DATA["ZONES"])!=4 or len(DATA["SHIPS"])!=4 or not DATA["RESOURCES"]:raise ValueError("Invalid game data")
for w in DATA["WEAPONS"]:
    if w["type"] not in DATA["WEAPON_TYPES"] or not 0<w["dmg"]<=1000 or not 0<w["range"]<=500:raise ValueError("Invalid weapon table")
