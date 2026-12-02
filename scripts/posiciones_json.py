# -*- coding: utf-8 -*-
"""Arma los datos de «Quién dice qué» (área reservada, /suscriptores/posiciones).

La página es de uso interno: sus datos NO están en este repositorio, que es público, ni viajan con la
página. Este programa los escribe en ~/.cache/explorarg/reservada/posiciones.json (o en la carpeta que
diga RESERVADA_CARPETA), que es de donde los sirve api/reservada.js después de los candados. Al sitio
publicado los sube `node scripts/reservada_subir.mjs --subir posiciones` (con orden de HDO).

Tres fuentes, las tres fuera del repositorio salvo la última:
  1. El contenido: quién entra, cómo se presenta a cada persona, las preguntas y los textos de la página
     (~/Explora_projects/_fuentes/posiciones/contenido.py, o la ruta que diga POSICIONES_CONTENIDO).
  2. El relevamiento de declaraciones (Markdown del informe): de sus tablas por actor salen las
     declaraciones de cada persona, tal como están escritas ahí.
  3. src/data/dicho_dato.json: los episodios de Del dicho al dato de quien los tiene (ya es público).
Y las caras: si al lado del contenido hay caras/<id>.jpg (208 px), la foto viaja dentro de los datos, con su crédito
(caras/creditos.json: de dónde salió cada una, autor y licencia). Tampoco están en el repositorio.

Uso: python3 scripts/posiciones_json.py [ruta_del_informe.md]
No inventa texto: corta si una persona no tiene declaraciones en el informe o si su frase no está textual.
"""
import base64, datetime, json, os, re, runpy, sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENIDO = os.environ.get("POSICIONES_CONTENIDO") or os.path.expanduser("~/Explora_projects/_fuentes/posiciones/contenido.py")
INFORME = os.path.expanduser("~/reports/2026.11.29 Informe - Declaraciones sobre la ley de biocombustibles tras la media sanción - borrador 7.md")
DICHO_DATO = os.path.join(REPO, "src", "data", "dicho_dato.json")
CARPETA = os.environ.get("RESERVADA_CARPETA") or os.path.expanduser("~/.cache/explorarg/reservada")
SALIDA = os.path.join(CARPETA, "posiciones.json")
PERIODO = "17/9/2026 al 29/11/2026"
CARAS = os.path.join(os.path.dirname(CONTENIDO), "caras")


def credito(c):
    """El renglón de crédito de una foto, como se lee en la página de la persona."""
    if c.get("fuente") == "Wikimedia Commons":
        return "Foto: " + ", ".join(x for x in (c.get("autor"), c.get("licencia")) if x) + ", vía Wikimedia Commons"
    if c.get("licencia") == "cuadro del video":          # la persona hablando, en el video oficial de la reunión
        return "Foto: cuadro del " + c["fuente"][0].lower() + c["fuente"][1:] + ", " + c["detalle"]
    return "Foto: " + ", ".join(x for x in (c.get("fuente"), c.get("detalle")) if x)


def tablas_del_informe(ruta):
    lines, i, out = open(ruta, encoding="utf-8").read().split("\n"), 0, []
    while i < len(lines):
        if lines[i].startswith("|"):
            filas = []
            while i < len(lines) and lines[i].startswith("|"):
                c = [x.strip() for x in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{3,}:?", x) for x in c):
                    filas.append(c)
                i += 1
            out.append(filas)
            continue
        i += 1
    return [t for t in out if t[0][0].lower().startswith("actor (") and len(t[0]) == 5]


ENLACE = re.compile(r"\[([^\[\]]+)\]\((https?://[^\s)]+)\)")


def llenar(texto, valores):
    """Completa los datos que van entre llaves. Lo que no conoce lo deja (lo completa la página)."""
    if isinstance(texto, (list, tuple)):
        return [llenar(t, valores) for t in texto]
    for k, v in valores.items():
        texto = texto.replace("{" + k + "}", str(v))
    return texto


def main():
    if not os.path.exists(CONTENIDO):
        raise SystemExit("no está el contenido: " + CONTENIDO)
    c = runpy.run_path(CONTENIDO)
    POSTURAS, SECTORES, VARA, PERSONAS, CORTOS, TEXTOS = (c[k] for k in ("POSTURAS", "SECTORES", "VARA", "PERSONAS", "CORTOS", "TEXTOS"))
    ruta = sys.argv[1] if len(sys.argv) > 1 else INFORME
    tablas = tablas_del_informe(ruta)
    if len(tablas) != 8:
        raise SystemExit(f"esperaba 8 tablas por actor en el informe y hay {len(tablas)}")
    dd = json.load(open(DICHO_DATO, encoding="utf-8"))
    ids = [p["id"] for p in PERSONAS]
    if len(ids) != len(set(ids)):
        raise SystemExit("hay ids repetidos")
    sectores, posturas, varas = {s["id"] for s in SECTORES}, {p["id"] for p in POSTURAS}, {v["id"] for v in VARA}
    todo = "\n".join(c for t in tablas for f in t[1:] for c in f)
    creditos = json.load(open(os.path.join(CARAS, "creditos.json"), encoding="utf-8")) if os.path.exists(os.path.join(CARAS, "creditos.json")) else {}
    personas = []
    for p in PERSONAS:
        if p["sector"] not in sectores or p["postura"] not in posturas:
            raise SystemExit("sector o postura desconocidos: " + p["id"])
        if any(q["vara"] not in varas for q in p["preguntas"]):
            raise SystemExit("pregunta con una vara desconocida: " + p["id"])
        pat = re.compile(p["match"])
        decl = []
        for t in tablas:
            for actor, postura, fecha, texto, enlace in t[1:]:
                if pat.search(actor) and texto.strip() not in ("", "-"):
                    decl.append({"fecha": fecha, "postura": postura, "actor": actor, "texto": texto,
                                 "enlaces": [{"label": a, "url": u} for a, u in ENLACE.findall(enlace)]})
        if not decl:
            raise SystemExit("sin declaraciones en el informe: " + p["id"])
        if p["frase"] and p["frase"]["texto"] not in todo:
            raise SystemExit("la frase no está textual en el informe: " + p["id"])
        q = {k: v for k, v in p.items() if k not in ("match", "dicho")}
        q["corto"] = CORTOS.get(p["id"], p["nombre"].split()[-1])       # el rótulo debajo de cada burbuja
        cara = os.path.join(CARAS, p["id"] + ".jpg")
        if os.path.exists(cara):
            if p["id"] not in creditos:
                raise SystemExit("hay una cara sin crédito: " + p["id"])
            q["foto"] = "data:image/jpeg;base64," + base64.b64encode(open(cara, "rb").read()).decode("ascii")
            q["fotoCredito"] = {"texto": credito(creditos[p["id"]]), "url": creditos[p["id"]].get("pagina")}
        q["declaraciones"] = decl
        q["dichoDato"] = ([{"n": e["n"], "cita": e["cita"], "sello": e["sello"]} for e in dd["episodios"] if e["orador"] == p["dicho"]]
                          if p["dicho"] else [])
        personas.append(q)
    por = {x["id"]: sum(1 for p in personas if p["postura"] == x["id"]) for x in POSTURAS}
    valores = {"personas": len(personas), "periodo": PERIODO, **por}
    textos = {k: llenar(v, valores) for k, v in TEXTOS.items()}
    faltan = sorted({m for v in textos.values() for t in (v if isinstance(v, list) else [v]) for m in re.findall(r"\{[^{}]+\}", t)} - {"{nombre}"})
    if faltan:
        raise SystemExit("textos con un dato sin completar: " + ", ".join(faltan))
    salida = {
        "meta": {"generado": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"), "hasta": PERIODO.split(" al ")[1], "estado": "borrador",
                 "nota": "Generado por scripts/posiciones_json.py desde el relevamiento de declaraciones - no editar a mano",
                 "periodo": PERIODO, "informe": os.path.basename(ruta)},
        "textos": textos, "posturas": POSTURAS, "sectores": SECTORES, "vara": VARA, "personas": personas,
    }
    os.makedirs(CARPETA, exist_ok=True)
    json.dump(salida, open(SALIDA, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("escrito", SALIDA, "| personas:", len(personas), "| por postura:", por,
          "| declaraciones:", sum(len(p["declaraciones"]) for p in personas),
          "| con frase:", sum(1 for p in personas if p["frase"]), "| con preguntas propias:", sum(1 for p in personas if p["preguntas"]),
          "| con cara:", sum(1 for p in personas if p.get("foto")), "| sin cara:", ", ".join(p["id"] for p in personas if not p.get("foto")) or "ninguna",
          "| KB:", os.path.getsize(SALIDA) // 1024)


if __name__ == "__main__":
    main()
