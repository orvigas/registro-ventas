import json
import os
import urllib.request
from datetime import datetime

URL = "https://uybqfvstrqdwbgwdlwfv.supabase.co/rest/v1"
KEY = "sb_publishable_D7_z0bK-gVlQ6B69kotZfQ_fdXK7UsK"
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}

TABLAS = [
    "turnos", "categorias", "metodos_pago", "catalogo_productos",
    "insumos", "mermas", "gastos_operativos", "ventas_turno",
    "promociones", "mesas", "estados_comanda", "comandas",
    "comanda_items", "recetas_ingredientes", "configuracion", "perfiles_usuarios",
]

stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
out_dir = os.path.join("backups", stamp)
os.makedirs(out_dir, exist_ok=True)

for t in TABLAS:
    req = urllib.request.Request(f"{URL}/{t}?select=*", headers=HEADERS)
    try:
        with urllib.request.urlopen(req) as res:
            data = json.loads(res.read().decode("utf-8"))
        with open(os.path.join(out_dir, f"{t}.json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        print(f"OK {t}: {len(data)} registros")
    except Exception as e:
        print(f"OMITIDA {t}: {e}")

print(f"\nRespaldo guardado en: {out_dir}")
