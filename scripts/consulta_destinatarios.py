#!/usr/bin/env python3
"""La lista de destinatarios de la consulta «El ejercicio» y la tabla con el enlace personal de cada uno.

Parte de las personas del relevamiento «Quién dice qué» (~/.cache/explorarg/reservada/posiciones.json) y les da a
cada una una clave al azar, que es su enlace (explorarg.com/ejercicio/<clave>). Nada de esto va al repositorio:

  ~/.cache/explorarg/consulta/destinatarios.json   la lista (la lee el sitio local; publicada la sube consulta_subir.mjs)
  <carpeta>/<nombre>.xlsx                          la tabla para HDO: nombre, cargo, biocombustible y enlace

A quien no está en ese relevamiento se lo suma en ~/.cache/explorarg/consulta/extras.json (nombre, cargo y sector).

Volver a correrlo NO cambia las claves ya dadas (un enlace enviado sigue valiendo): solo agrega a quien falte.
El biocombustible de cada uno es una propuesta: por su sector o por su provincia; el que queda "a definir" lo decide HDO
(se corrige en la columna de la planilla y se vuelve a correr con --leer <planilla>).

  python3 scripts/consulta_destinatarios.py                    arma o completa la lista y escribe la tabla (borrador siguiente)
  python3 scripts/consulta_destinatarios.py --leer tabla.xlsx  toma de esa tabla el biocombustible corregido por HDO
"""
import json, re, secrets, sys, unicodedata
from pathlib import Path

CACHE = Path.home() / ".cache" / "explorarg"
LISTA = CACHE / "consulta" / "destinatarios.json"
SALIDA = Path.home() / "Explora_projects" / "videos-fundamentos" / "Revision actual"
SITIO = "https://explorarg.com/ejercicio/"
BIOETANOL = ("Salta", "Tucumán", "Jujuy", "Córdoba")
BIODIESEL = ("Santa Fe", "Buenos Aires", "La Pampa", "San Luis", "Entre Ríos")
ROTULO = {"biodiesel": "Biodiésel", "bioetanol": "Bioetanol"}


def propuesta(p):
    """(biocombustible, por qué). El tercer caso es provisorio: lo define HDO."""
    if p["sector"] in ROTULO:
        return p["sector"], "por su sector"
    for prov in BIOETANOL:
        if prov in p["cargo"]:
            return "bioetanol", f"por su provincia ({prov})"
    for prov in BIODIESEL:
        if prov in p["cargo"]:
            return "biodiesel", f"por su provincia ({prov})"
    return "biodiesel", "A DEFINIR"


def llano(t):
    return re.sub(r"[^a-z]+", "-", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()).strip("-")


def main():
    from openpyxl import Workbook, load_workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    personas = json.loads((CACHE / "reservada" / "posiciones.json").read_text())["personas"]
    # Los que HDO suma a mano y no están en el relevamiento: extras.json, al lado de la lista (fuera del repositorio),
    # con nombre, cargo y sector de cada uno
    extras = LISTA.parent / "extras.json"
    if extras.exists():
        ya = {p["nombre"] for p in personas}
        personas = personas + [p for p in json.loads(extras.read_text()) if p["nombre"] not in ya]
    lista = json.loads(LISTA.read_text()) if LISTA.exists() else {}
    por_nombre = {v["nombre"]: k for k, v in lista.items() if not v.get("prueba")}

    corregido = {}
    if "--leer" in sys.argv:
        hoja = load_workbook(sys.argv[sys.argv.index("--leer") + 1]).active
        for fila in hoja.iter_rows(min_row=2, values_only=True):
            if fila[1] and fila[3]:
                bio = llano(str(fila[3]))
                assert bio in ROTULO, f"Biocombustible que no entiendo en la planilla: {fila[3]!r} ({fila[1]})"
                corregido[fila[1]] = bio

    filas = []
    for p in personas:
        bio, porque = propuesta(p)
        clave = por_nombre.get(p["nombre"]) or secrets.token_urlsafe(12)
        anterior = lista.get(clave, {})
        if p["nombre"] in corregido:
            bio, porque = corregido[p["nombre"]], "definido por HDO"
        elif anterior.get("definido"):
            bio, porque = anterior["biocombustible"], "definido por HDO"
        lista[clave] = {"nombre": p["nombre"], "biocombustible": bio, **({"definido": True} if porque == "definido por HDO" else {})}
        filas.append((p["nombre"], p["cargo"], ROTULO[bio], porque, SITIO + clave))
    LISTA.parent.mkdir(parents=True, exist_ok=True)
    LISTA.write_text(json.dumps(lista, ensure_ascii=False, indent=2))

    n = 1
    while (SALIDA / f"20 - El ejercicio - enlaces personales - borrador {n}.xlsx").exists():
        n += 1
    destino = SALIDA / f"20 - El ejercicio - enlaces personales - borrador {n}.xlsx"
    libro = Workbook(); hoja = libro.active; hoja.title = "Enlaces"
    hoja.append(["N.º", "Nombre", "Cargo", "Biocombustible", "Cómo se asignó", "Enlace personal"])
    for c in hoja[1]:
        c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="0B1A33")
    for i, f in enumerate(filas, 1):
        hoja.append([i, f[0], f[1], f[2], f[3], f[4]])
        celda = hoja.cell(row=i + 1, column=6); celda.hyperlink = f[4]; celda.font = Font(color="1E3A8A", underline="single")
        if f[3] == "A DEFINIR":
            for col in (4, 5):
                hoja.cell(row=i + 1, column=col).fill = PatternFill("solid", fgColor="FFE08A")
    for col, ancho in zip("ABCDEF", (6, 30, 62, 16, 28, 58)):
        hoja.column_dimensions[col].width = ancho
    for fila in hoja.iter_rows(min_row=2):
        fila[2].alignment = Alignment(wrap_text=True, vertical="top")
    hoja.freeze_panes = "A2"
    libro.save(destino)
    a_definir = sum(1 for f in filas if f[3] == "A DEFINIR")
    print(f"{len(filas)} destinatarios · {a_definir} con el biocombustible a definir\n{destino}")


if __name__ == "__main__":
    main()
