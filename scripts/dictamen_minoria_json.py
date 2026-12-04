#!/usr/bin/env python3
"""Cifras de la página "El dictamen de minoría, argumento por argumento" (/dictamen-de-minoria).

El dictamen de minoría de Diputados del 2/12/2026 (expediente 0058-S-2026) mantiene el artículo 39
de la media sanción (10% por grupo económico; 10% con tope de 50.000 t por empresa elaboradora),
reserva 5 puntos del corte a las no integradas hasta el fin de la ley y les da a los grupos
económicos 18 meses en los que cada planta cuenta sola. Este programa hace esas cuentas con los
mismos datos de la página "Situación al 19/11/2026":

  - output/articulo-tres-empresas/hechos.json   el segmento del primer año, sin redondear
  - src/data/situacion_2026_11_19.json          los 14 oferentes no integrados y su capacidad
  - src/data/empresas.json                      cupo y ventas al corte por empresa y provincia

y deja en src/data/dictamen_minoria.json solo lo que la página muestra. No inventa ninguna cifra.
Es además el control: si una cuenta deja de coincidir con lo que ya está publicado en el sitio
(193.905 t de faltante, 92.272 t de límite, 42.272 t que el tope le saca a cada una), falla y no
escribe nada. Si los datos del sitio se regeneran, este control se revisa, no se fuerza.

El 10% del artículo 39 a) se calcula sobre el segmento reservado (decisión de HDO, 20/11/2026).

Uso:  python3 scripts/dictamen_minoria_json.py
"""
import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
HECHOS = RAIZ / 'output/articulo-tres-empresas/hechos.json'
SITUACION = RAIZ / 'src/data/situacion_2026_11_19.json'
EMPRESAS = RAIZ / 'src/data/empresas.json'
SALIDA = RAIZ / 'src/data/dictamen_minoria.json'

TOPE = 50000
DESDE, HASTA = '2025-10', '2026-09'  # los doce meses de la página Situación (corte a septiembre de 2026)
GRUPO = 'GRUPO BOJANICH'  # así figura en los datos; en el sitio se lo nombra Grupo Bahía Energía (Bojanich)

# Artículo 38 del dictamen de minoría: puntos del corte reservados a las no integradas
PERIODOS = [
    ('anio1', 'Primer año', 'con el corte de 7,5%', 7.5),
    ('2028', 'Hasta 2028', 'desde el corte de 10% hasta el 31/12/2028', 6.5),
    ('2029', '2029', 'durante 2029', 5.5),
    ('2030', 'De 2030 al fin de la ley', 'desde el 1/1/2030 y hasta el fin de la vigencia', 5.0),
]
MS_2031 = 4.0  # media sanción: 4 puntos de 2031 a 2035 (y ninguno desde 2036)

NOMBRES = {
    'BIO RAMALLO S.A.': 'Bio Ramallo', 'BIOBIN S.A.': 'Biobin', 'BIOBAHIA S.A.': 'Biobahía',
    'AOM S.A.': 'AOM', 'ARIPAR S.A.': 'Aripar', 'BIOCORBA S.A.': 'Biocorba',
    'REFINAR BIO S.A.': 'Refinar Bio', 'BIOBAL ENERGY S.A.': 'Biobal Energy',
    'COLALAO DEL VALLE S.A.': 'Colalao del Valle', 'AGRO M Y G S.A.': 'Agro M y G',
}
PROVINCIAS = {'SANTA FE': 'Santa Fe', 'SAN LUIS': 'San Luis'}


def main():
    hechos = json.loads(HECHOS.read_text())
    sit = json.loads(SITUACION.read_text())
    empresas = json.loads(EMPRESAS.read_text())['empresas']
    oferentes = sit['oferentes']
    punto = hechos['seg1'] / 7.5  # toneladas de biodiésel de un punto de corte

    def puede(o, limite, sueltos=False):
        """Lo que puede ofrecer cada oferente: art. 39 a) i (empresa) y ii (grupo)."""
        if o['grupo']:
            # durante los 18 meses cada planta del grupo cuenta sola (ninguna pasa de 50.000 t)
            return o['adecuacion'] if sueltos else min(o['capacidad'], limite)
        return min(o['capacidad'], limite, TOPE)

    periodos = []
    for pid, rotulo, cuando, reservado in PERIODOS:
        segmento = punto * reservado
        limite = segmento * 0.10
        permitido = sum(puede(o, limite) for o in oferentes)
        periodos.append({
            'id': pid, 'rotulo': rotulo, 'cuando': cuando, 'reservado': reservado,
            'segmento': round(segmento), 'grupo': round(limite), 'independiente': TOPE,
            'saca': round(limite - TOPE), 'permitido': round(permitido),
            'saldo': round(permitido - segmento),
        })
    p1, p2, p3, p4 = periodos

    # ---- el control contra lo que ya está publicado en la página Situación
    assert p1['segmento'] == sit['segmento'] == 922721, p1
    assert p1['grupo'] == sit['diez'] == 92272, p1
    assert p1['saca'] == sit['pierde_cada_una'] == 42272, p1
    assert p1['saldo'] == -sit['faltante_con_tope'] == -193905, p1
    assert (p2['saldo'], p3['saldo']) == (-107784, -21664), (p2, p3)
    assert p4['saldo'] > 0 and p4['grupo'] > TOPE, p4
    # las tres de más de 50.000 t tienen capacidad para llegar al 10% en todos los períodos
    tres = [o for o in oferentes if o['tres']]
    assert len(tres) == 3 and all(o['capacidad'] >= p1['grupo'] for o in tres)

    ms_segmento = punto * MS_2031
    assert ms_segmento * 0.10 < TOPE  # en la media sanción, desde 2031 el 10% queda debajo del tope

    # ---- los 18 meses: cada planta de un grupo cuenta sola
    grupo = next(o for o in oferentes if o['id'] == GRUPO)
    grupos = [o for o in oferentes if o['grupo']]
    demas = sum(puede(o, p1['grupo'], sueltos=True) for o in oferentes if o['id'] != GRUPO)
    total_sueltos = demas + grupo['adecuacion']
    assert grupo['sociedades'] == 8 and grupo['adecuacion'] == grupo['capacidad'] == 348000
    assert (len(grupos), sum(o['sociedades'] for o in grupos), sum(o['sociedades'] for o in oferentes)) == (4, 14, 24)
    assert demas == 652000 and total_sueltos == 1000000
    assert round(hechos['seg1'] - demas) == 270721

    # ---- Buenos Aires: las empresas con cupo en los doce meses
    def doce(e):
        filas = [r for r in e['serie'] if DESDE <= r[0] <= HASTA]
        return sum(r[2] or 0 for r in filas), sum(r[3] or 0 for r in filas)  # cupo, ventas al corte

    con_cupo = []
    for e in empresas:
        cupo, ventas = doce(e)
        if cupo > 0 or ventas > 0:
            con_cupo.append({**e, 'cupo12': cupo, 'ventas12': ventas})
    cupo_pais = sum(e['cupo12'] for e in con_cupo)
    ba = sorted((e for e in con_cupo if e['provincia'] == 'PROVINCIA DE BUENOS AIRES'), key=lambda e: -e['cupo12'])
    ba_grupo = [e for e in ba if e['grupo'] == GRUPO]
    cupo_ba = sum(e['cupo12'] for e in ba)
    assert (len(con_cupo), len(ba), len(ba_grupo)) == (25, 10, 7), (len(con_cupo), len(ba), len(ba_grupo))
    # las ventas del grupo en empresas.json son las mismas de la página Situación (redondeo de por medio)
    assert grupo['ventas12'] == 230430 and abs(sum(e['ventas12'] for e in con_cupo if e['grupo'] == GRUPO) - grupo['ventas12']) < 2

    por_empresa = {e['empresa']: e for e in con_cupo}
    salida = {
        '_': 'Generado por scripts/dictamen_minoria_json.py desde hechos.json, situacion_2026_11_19.json y empresas.json. No editar a mano.',
        'corte_datos': sit['corte_datos'],
        'ventana': {'desde': DESDE, 'hasta': HASTA},
        'tope': TOPE,
        'periodos': periodos,
        'media_sancion_2031': {'reservado': MS_2031, 'segmento': round(ms_segmento), 'grupo': round(ms_segmento * 0.10)},
        'adecuacion': {
            'grupo': grupo['nombre'], 'sociedades': grupo['sociedades'], 'capacidad': grupo['capacidad'],
            'ventas12': grupo['ventas12'], 'limite_grupo': p1['grupo'],
            'pct_grupo': round(100 * grupo['capacidad'] / hechos['seg1'], 1),
            'pct_independiente': round(100 * TOPE / hechos['seg1'], 1),
            'demas': demas, 'oferta_total': total_sueltos,
            'solo_el_grupo': round(hechos['seg1'] - demas),
            'solo_el_grupo_13_18': round(punto * 6.5 - demas),
        },
        'grupos': [{'nombre': o['nombre'], 'sociedades': o['sociedades'], 'capacidad': o['capacidad']} for o in grupos],
        'sociedades_en_grupos': sum(o['sociedades'] for o in grupos),
        'no_integradas': sum(o['sociedades'] for o in oferentes),
        'buenos_aires': {
            'empresas_pais': len(con_cupo),
            'empresas': [{'nombre': NOMBRES[e['empresa']], 'del_grupo': e['grupo'] == GRUPO,
                          'cupo': round(e['cupo12']), 'ventas': round(e['ventas12'])} for e in ba],
            'cupo': round(cupo_ba),
            'pct_del_pais': round(100 * cupo_ba / cupo_pais, 1),
            'del_grupo': len(ba_grupo),
            'cupo_del_grupo': round(sum(e['cupo12'] for e in ba_grupo)),
            'pct_del_grupo': round(100 * sum(e['cupo12'] for e in ba_grupo) / cupo_ba, 1),
        },
        'tres': [{'nombre': o['nombre'], 'provincia': PROVINCIAS[por_empresa[o['id']]['provincia']]} for o in tres],
    }
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + '\n')
    print(f'Escrito {SALIDA.relative_to(RAIZ)}')
    for p in periodos:
        print(f"  {p['rotulo']:<26} segmento {p['segmento']:>9,} | grupo {p['grupo']:>7,} | empresa {TOPE:>7,} | saldo {p['saldo']:>+9,}".replace(',', '.'))
    a, b = salida['adecuacion'], salida['buenos_aires']
    print(f"  18 meses: el grupo hasta {a['capacidad']:,} t ({a['pct_grupo']}%), la independiente {TOPE:,} t ({a['pct_independiente']}%); solo el grupo {a['solo_el_grupo']:,} t".replace(',', '.'))
    print(f"  Buenos Aires: {len(ba)} empresas, {b['pct_del_pais']}% del cupo; {b['del_grupo']} del grupo, {b['pct_del_grupo']}% del cupo de la provincia")


if __name__ == '__main__':
    main()
