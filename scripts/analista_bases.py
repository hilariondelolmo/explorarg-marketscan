#!/usr/bin/env python3
"""
Lista chica de nombres para el Analista (src/data/analista_bases.json).

El Analista tiene que poder pedir todo lo que está en las bases de explorarg
(regla de HDO, 27/11/2026). Parte de esas bases no viaja con la página ni con
la función: las páginas de Gas Oil las bajan aparte de public/data (son 17 MB,
más los archivos de cada estación). Para que la función que traduce el pedido
no tenga que cargarlas, acá se sacan solo los nombres que la IA y los menús
necesitan: provincias, empresas, sectores, combustibles, importadores, países,
terminales, localidades de las estaciones, y de qué mes a qué mes hay datos.
No lleva ninguna cifra.

Los números los sigue calculando la página, que baja la base cuando el pedido
la necesita (src/lib/analista/bases.js). El banco de prueba
(scripts/analista_prueba.mjs) falla si esta lista no coincide con las bases:
si eso pasa, hay que volver a correr este script.

Lo llama scripts/regenerate_gasoil.py al final. También corre solo:

    python3 scripts/analista_bases.py            # escribe
    python3 scripts/analista_bases.py --dry-run  # muestra qué cambiaría
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PUBLICOS = RAIZ / "public" / "data"
SALIDA = RAIZ / "src" / "data" / "analista_bases.json"


def leer(nombre):
    with open(PUBLICOS / nombre, encoding="utf-8") as f:
        return json.load(f)


def armar():
    imp = leer("gasoil_importaciones.json")
    ses = leer("gasoil_sesco.json")
    ter = leer("gasoil_terminales.json")
    ret = leer("gasoil_retail.json")
    pro = leer("gasoil_productos.json")
    # de qué mes a qué mes hay precio de cada producto del relevamiento abierto por producto
    precios = {}
    for col in pro["columnas"]:
        if not col.startswith("p"):
            continue
        con_dato = [pro["mes"][i] for i, v in enumerate(pro[col]) if v and pro["w" + col[1:]][i]]
        if con_dato:
            precios[col] = [pro["meses"][min(con_dato)], pro["meses"][max(con_dato)]]
    # las empresas que más combustible vendieron en los últimos doce meses, en orden (solo los nombres)
    ultimos = set(ses["meses"][-12:])
    vendido = {}
    for pid in ("go2", "go3", "nafta2", "nafta3"):
        col = ses["valores"][pid]
        for fila, v in zip(col["i"], col["v"]):
            if ses["meses"][ses["mes"][fila]] in ultimos:
                vendido[ses["emp"][fila]] = vendido.get(ses["emp"][fila], 0) + v
    principales = [ses["empresas"][e] for e, _ in sorted(vendido.items(), key=lambda kv: -kv[1])[:15]]
    meses_estaciones = sorted(p.stem for p in (PUBLICOS / "gasoil_mes").glob("*.json"))
    # localidades de las estaciones, por provincia (índice de provincia de gasoil_precios.json -> nombres)
    localidades = {}
    for boca in ret["bocas"]:
        localidades.setdefault(str(boca[3]), set()).add(" ".join(str(boca[4] or "").upper().split()))
    return {
        "nota": "Nombres y fechas de las bases de public/data que usa el Analista. Sin cifras. Lo arma scripts/analista_bases.py.",
        "importaciones": {
            "desde": imp["meses"][min(imp["mes"])],
            "hasta": imp["meses"][max(imp["mes"])],
            "importadores": [x["nombre"] for x in imp["importadores"]],
            "cammesa": imp["importadores"][imp["cammesa"]]["nombre"],
            "paises": [x["nombre"] for x in imp["paises"]],
        },
        "sesco": {
            "desde": ses["meses"][min(ses["mes"])],
            "hasta": ses["meses"][max(ses["mes"])],
            "provincias": ses["provincias"],
            "empresas": ses["empresas"],
            "principales": principales,
            "sectores": ses["sectores"],
            "productos": [{k: p[k] for k in ("id", "nombre", "unidad", "desde", "hasta")} for p in ses["productos"]],
        },
        "terminales": {
            "desde": ter["meses"][min(ter["mes"])],
            "hasta": ter["meses"][max(ter["mes"])],
            "empresas": ter["empresas"],
            "terminales": ter["terminales"],
            "productos": [p["id"] for p in ter["productos"]],
        },
        "relevamiento": {"precios": precios},
        "estaciones": {
            "desde": meses_estaciones[0],
            "hasta": meses_estaciones[-1],
            "localidades": {k: sorted(v - {""}) for k, v in sorted(localidades.items(), key=lambda kv: int(kv[0]))},
        },
    }


def escribir(dry=False):
    nuevo = json.dumps(armar(), ensure_ascii=False, separators=(",", ":")) + "\n"
    viejo = SALIDA.read_text(encoding="utf-8") if SALIDA.exists() else None
    if nuevo == viejo:
        print(f"  = src/data/{SALIDA.name} (sin cambios)")
        return False
    if not dry:
        SALIDA.write_text(nuevo, encoding="utf-8")
    print(f"  {'[dry-run] ' if dry else '✓ '}src/data/{SALIDA.name} ({len(nuevo) // 1024} KB)")
    return True


if __name__ == "__main__":
    escribir(dry="--dry-run" in sys.argv)
