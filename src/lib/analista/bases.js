// Analista (Agente Explorarg) - las bases que la página baja aparte.
//
// Regla de HDO (27/11/2026): todo lo que está en las bases de explorarg tiene que
// poder pedirse. Parte de esas bases no viaja con la página: las páginas de Gas
// Oil las bajan de public/data cuando las abren (son 17 MB, más un archivo por
// mes con cada estación). El Analista hace lo mismo: la consulta dice qué bases
// necesita (basesNecesarias), la página las baja y recién ahí se calcula.
//
// La función que traduce el pedido no las carga: trabaja con una lista chica de
// nombres (src/data/analista_bases.json, scripts/analista_bases.py) que llega en
// ctx.indice. Las bases bajadas llegan en ctx.bases, por su clave.
//
// Las cuentas son las de las páginas: Importaciones (sin CAMMESA, precio = CIF
// sobre toneladas), Tablas SESCO, el relevamiento de precios (precio ponderado
// por volumen, sin los meses anómalos) y la pestaña Gas oil de Márgenes.

import { COMBUSTIBLES, METRICAS } from './catalogo.js';
import { Acumulador, PROVINCIA_TXT, mesesEntre, mesTxt, ponderar, promediarMeses, tramosPorMes } from './medir.js';
import { MESES_SIN_PRECIO_DE_GASOIL } from './productos.js';

/** El archivo de public/data de cada base. */
export const ARCHIVO_DE_BASE = { importaciones: 'gasoil_importaciones', sesco: 'gasoil_sesco', retail: 'gasoil_retail', productos: 'gasoil_productos', terminales: 'gasoil_terminales' };
/** Dónde está una base, a partir de public/data: las estaciones de cada mes van en un archivo por mes. */
export const rutaDeBase = (clave) => (clave.startsWith('mes:') ? `gasoil_mes/${clave.slice(4)}.json` : `${ARCHIVO_DE_BASE[clave]}.json`);

// El precio por canal sale de los datos que viajan con la página; por provincia, bandera o tipo de negocio hace falta el cruce fino.
const CRUCE_FINO = ['jurisdiccion', 'bandera', 'negocio'];
export const pideCruceFino = (q) => CRUCE_FINO.includes(q?.agrupar) || CRUCE_FINO.some((f) => q?.filtros?.[f]?.length);

/** Los meses que toca el pedido (el período y, si compara, también el período inicial). */
function mesesDelPedido(q) {
  const meses = new Set(q.desde && q.hasta ? mesesEntre(q.desde, q.hasta) : []);
  if (q.desde0 && q.hasta0) for (const m of mesesEntre(q.desde0, q.hasta0)) meses.add(m);
  return [...meses].sort();
}

/** Las bases que hay que bajar para calcular un pedido (las claves de ctx.bases). Sirve para la consulta entera o para una sola medida. */
export function basesNecesarias(q) {
  const familia = METRICAS[q?.metricas?.[0] ?? q?.metrica]?.familia;
  if (familia === 'importaciones') return ['importaciones'];
  if (familia === 'sesco') return ['sesco'];
  if (familia === 'canales') return pideCruceFino(q) ? ['retail'] : [];
  if (familia === 'relevamiento' || familia === 'refinacion') return ['productos'];
  if (familia === 'terminales') return ['terminales'];
  if (familia === 'estaciones') return ['retail', ...mesesDelPedido(q).map((m) => `mes:${m}`)];
  return [];
}

const SIN_BASE = { error: 'Todavía no se bajaron los datos de ese pedido.' };
/** Los índices de una lista que corresponden a los valores elegidos (null si no hay filtro). */
const indices = (lista, elegidos) => (elegidos?.length ? new Set(lista.map((x, i) => (elegidos.includes(x) ? i : -1)).filter((i) => i >= 0)) : null);
const conComa = (n) => String(n).replace('.', ',');
const variosMeses = (tramos) => tramos.some((t) => t.desde !== t.hasta);
const NOTA_PROMEDIO = 'En un tramo de varios meses es el promedio simple de los precios de cada mes, en pesos corrientes.';
const notaSinPrecio = (anomalos, porMes) => {
  const meses = [...anomalos].filter((m) => porMes.has(m)).sort();
  return meses.length ? `Sin los precios de ${meses.join(', ')}: en esos meses el relevamiento trae valores anómalos y el sitio no los usa.` : null;
};

// Meses anómalos propios de las naftas (decisión de HDO del 07 y el 12/10/2026): los mismos de src/lib/gasoil.js
// (MESES_ANOMALOS_PRODUCTOS). El banco de prueba controla que sigan iguales.
export const MESES_ANOMALOS_DE_NAFTAS = { pn_np: ['2015-01', '2017-02', '2025-04', '2025-06', '2025-09'], pn_ns: ['2026-03'] };

// Precio por canal: de qué grado y qué precio es cada medida (s = surtidor, c = con impuestos, n = sin impuestos).
const DE_CANAL = {
  precio_canal: { grados: [2], campo: 'n' },
  precio_canal_con_impuestos: { grados: [2], campo: 'c' },
  precio_canal_surtidor: { grados: [2], campo: 's' },
  precio_canal_g3: { grados: [3], campo: 'n' },
  precio_canal_g3_con_impuestos: { grados: [3], campo: 'c' },
  precio_canal_g3_surtidor: { grados: [3], campo: 's' },
  gasoil_relevado: { grados: [2, 3], campo: null },
  gasoil_relevado_g2: { grados: [2], campo: null },
  gasoil_relevado_g3: { grados: [3], campo: null },
};
// en el cruce por canal que viaja con la página: [mes, canal dist, canal com, vol2, surt2, conimp2, sinimp2, vol3, surt3, conimp3, sinimp3]
const COLUMNA = { 2: { w: 3, s: 4, c: 5, n: 6 }, 3: { w: 7, s: 8, c: 9, n: 10 } };

// Crack spread de refinación: a de naftas y b de gas oil por cada a + b de crudo
const RATIOS = { 211: [1, 1], 321: [2, 1], 532: [3, 2] };
const BARRILES_POR_M3 = 6.2898;
const MEZCLA_DE_CRUDO = [['escalante', 'Escalante', 0.5], ['canadon_seco', 'Cañadón Seco', 0.5]];

const lindoLugar = (t) => String(t ?? '').toLowerCase().replace(/(^|[\s.(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const normLugar = (t) => String(t ?? '').toUpperCase().split(/\s+/).filter(Boolean).join(' ');

/** El nombre de una estación: bandera, dirección, localidad y quién la opera. */
export function etiquetaEstacion(clave, ctx) {
  const R = ctx.bases?.retail;
  const rel = ctx.fuentesPrecio?.gasoilPrecios;
  const boca = R ? bocasPorNumero(R).get(Number(clave)) : null;
  if (!boca) return `Estación ${clave}`;
  const [, op, band, , localidad, direccion] = boca;
  return [rel?.banderas?.[band], [lindoLugar(direccion), lindoLugar(localidad)].filter(Boolean).join(', '), R.operadores?.[op]].filter(Boolean).join(' · ');
}

// Precios de surtidor mal cargados: en cada mes hay bocas que informan 2,38 pesos por litro en vez de 2.380 (cerca
// de tres de cada mil). En el promedio de una provincia no pesan, pero arruinan un ranking de estaciones. Regla
// propia del Analista, solo para las estaciones una por una: no entra el precio que queda por debajo de la mitad
// o por encima del doble de la mediana del país en ese mes.
const MEDIANAS = new WeakMap();
function medianaDelMes(M, g) {
  if (!MEDIANAS.has(M)) MEDIANAS.set(M, {});
  const guardadas = MEDIANAS.get(M);
  if (guardadas[g] === undefined) {
    const precios = [];
    for (let i = 0; i < M.boca.length; i++) if (M[`s${g}`][i] && M[`w${g}`][i]) precios.push(M[`s${g}`][i] / 100);
    precios.sort((x, y) => x - y);
    guardadas[g] = precios.length ? (precios[Math.floor((precios.length - 1) / 2)] + precios[Math.ceil((precios.length - 1) / 2)]) / 2 : null;
  }
  return guardadas[g];
}

const BOCAS = new WeakMap();
function bocasPorNumero(R) {
  if (!BOCAS.has(R)) BOCAS.set(R, new Map(R.bocas.map((b) => [b[0], b])));
  return BOCAS.get(R);
}

export const FAMILIAS_DE_BASES = {
  // Importaciones de gas oil por importador y país (despachos de aduana): la cuenta de la página Importaciones.
  importaciones(q, ctx, tramos) {
    const D = ctx.bases?.importaciones;
    if (!D) return SIN_BASE;
    const porMes = tramosPorMes(tramos);
    const tramosDe = D.meses.map((m) => porMes.get(m) ?? null);
    const cammesa = D.cammesa;
    const importador = indices(D.importadores.map((x) => x.nombre), q.filtros?.importador);
    const paises = D.paises.map((x) => x.nombre);
    const origen = indices(paises, q.filtros?.origen);
    const procedencia = indices(paises, q.filtros?.procedencia);
    const acc = new Acumulador(tramos.length, ['ton', 'cif', 'fob', 'n']);
    for (let r = 0; r < D.mes.length; r++) {
      const cuales = tramosDe[D.mes[r]];
      if (!cuales) continue;
      // como el tablero: sin CAMMESA, salvo que el pedido la nombre
      if (importador ? !importador.has(D.imp[r]) : D.imp[r] === cammesa) continue;
      if ((origen && !origen.has(D.ori[r])) || (procedencia && !procedencia.has(D.pro[r]))) continue;
      const grupo = q.agrupar === 'importador' ? D.importadores[D.imp[r]].nombre : q.agrupar === 'origen' ? paises[D.ori[r]] : q.agrupar === 'procedencia' ? paises[D.pro[r]] : null;
      for (const i of cuales) acc.sumar(grupo, i, { ton: D.ton[r], cif: D.cif[r], fob: D.fob[r], n: D.n[r] });
    }
    const notas = ['Despachos de importación de gas oil (posición 2710.19.21) por aduana. País de origen es donde se produjo el gas oil; país de procedencia, desde donde se embarcó.'];
    if (!importador) notas.push(`Sin las compras de ${D.importadores[cammesa].nombre}, que importa para las usinas eléctricas, igual que el tablero de Importaciones. Para verlas, hay que tildarla en el menú Importador.`);
    const ultimo = D.meses[D.mes.reduce((x, y) => Math.max(x, y))];
    if (tramos[tramos.length - 1].hasta > ultimo) notas.push(`Hay importaciones cargadas hasta ${mesTxt(ultimo)}: los meses que siguen no cuentan.`);
    const conDato = (f) => (c) => (c.n > 0 ? f(c) : null);
    const valores = {
      importacion_toneladas: conDato((c) => c.ton),
      importacion_m3: conDato((c) => c.ton / D.densidad_go),
      importacion_valor: conDato((c) => c.cif),
      importacion_precio: (c) => (c.ton > 0 ? c.cif / c.ton : null),
      importacion_precio_fob: (c) => (c.ton > 0 ? c.fob / c.ton : null),
      importacion_despachos: conDato((c) => c.n),
    };
    if (q.metrica === 'importacion_m3') notas.push(`Las toneladas se pasan a metros cúbicos con la densidad del gas oil (${conComa(D.densidad_go)}).`);
    if (q.metrica === 'importacion_precio') notas.push('Precio CIF = valor CIF (con flete y seguro) sobre las toneladas del período.');
    if (q.metrica === 'importacion_precio_fob') notas.push('Precio FOB = valor FOB (sin flete ni seguro) sobre las toneladas del período.');
    return { acc, valor: valores[q.metrica], notas };
  },

  // Ventas de combustibles por provincia, empresa y sector (tablas SESCO de la Secretaría de Energía).
  sesco(q, ctx, tramos) {
    const D = ctx.bases?.sesco;
    if (!D) return SIN_BASE;
    const combustible = COMBUSTIBLES[q.combustible];
    const ids = combustible ? (combustible.de ?? [q.combustible]).filter((id) => D.valores[id]) : [];
    if (!ids.length) return { error: 'No quedó claro de qué combustible se piden las ventas.' };
    const porMes = tramosPorMes(tramos);
    const tramosDe = D.meses.map((m) => porMes.get(m) ?? null);
    const provincia = indices(D.provincias, q.filtros?.jurisdiccion);
    const empresa = indices(D.empresas, q.filtros?.comercializadora);
    const sector = indices(D.sectores, q.filtros?.sector);
    const [columna, nombres] = q.agrupar === 'jurisdiccion' ? [D.prov, D.provincias] : q.agrupar === 'comercializadora' ? [D.emp, D.empresas] : q.agrupar === 'sector' ? [D.sec, D.sectores] : [null, null];
    const acc = new Acumulador(tramos.length, ['a']);
    for (const id of ids) {
      const { i: I, v: V } = D.valores[id];
      for (let k = 0; k < I.length; k++) {
        const r = I[k];
        const cuales = tramosDe[D.mes[r]];
        if (!cuales) continue;
        if ((provincia && !provincia.has(D.prov[r])) || (empresa && !empresa.has(D.emp[r])) || (sector && !sector.has(D.sec[r]))) continue;
        const grupo = columna ? nombres[columna[r]] : null;
        for (const t of cuales) acc.sumar(grupo, t, { a: V[k] });
      }
    }
    const fichas = ids.map((id) => D.productos.find((p) => p.id === id));
    const unidad = fichas[0].unidad === 'ton' ? 't' : fichas[0].unidad;
    const notas = ['Ventas al mercado de las tablas SESCO de la Secretaría de Energía: no incluyen las ventas entre empresas del sector.'];
    if (!sector) notas.push('Entran todos los sectores, también bunker y usinas eléctricas.');
    const hasta = fichas.map((p) => p.hasta).sort()[0];
    const desde = fichas.map((p) => p.desde).sort().at(-1);
    if (tramos[0].desde < desde || tramos[tramos.length - 1].hasta > hasta) notas.push(`De ${combustible.etiqueta} hay ventas cargadas de ${mesTxt(desde)} a ${mesTxt(hasta)}.`);
    return { acc, valor: (c) => c.a, notas, m: { unidad, nombre: `Ventas de ${combustible.etiqueta}` } };
  },

  // El precio y el volumen del gas oil según el canal, la provincia, la bandera y el tipo de negocio (relevamiento Res. 1104/2004).
  canales(q, ctx, tramos) {
    const rel = ctx.fuentesPrecio?.gasoilPrecios;
    if (!rel?.canales?.length) return { error: 'El sitio no tiene cargado el relevamiento de precios por canal.' };
    const fino = pideCruceFino(q);
    const D = fino ? ctx.bases?.retail : null;
    if (fino && !D) return SIN_BASE;
    const { grados, campo } = DE_CANAL[q.metrica];
    const porMes = tramosPorMes(tramos);
    const tramosDe = rel.meses.map((m) => porMes.get(m) ?? null);
    const anomalos = new Set(MESES_SIN_PRECIO_DE_GASOIL);
    const distribucion = indices(rel.canales_distribucion, q.filtros?.distribucion);
    const canal = indices(rel.canales_comercializacion, q.filtros?.canal);
    const provincia = indices(rel.provincias, q.filtros?.jurisdiccion);
    const bandera = indices(rel.banderas, q.filtros?.bandera);
    const negocio = indices(rel.tipos_negocio, q.filtros?.negocio);
    // las dos fuentes, leídas igual: el cruce por canal que viaja con la página y el cruce fino (en columnas, precios en centavos)
    const n = fino ? D.mes.length : rel.canales.length;
    const de = fino
      ? { mes: (i) => D.mes[i], cd: (i) => D.cd[i], cc: (i) => D.cc[i], w: (g, i) => D[`w${g}`][i], p: (g, i) => D[`${campo}${g}`][i] / 100 }
      : { mes: (i) => rel.canales[i][0], cd: (i) => rel.canales[i][1], cc: (i) => rel.canales[i][2], w: (g, i) => rel.canales[i][COLUMNA[g].w], p: (g, i) => rel.canales[i][COLUMNA[g][campo]] };
    const grupoDe =
      q.agrupar === 'canal' ? (i) => rel.canales_comercializacion[de.cc(i)]
        : q.agrupar === 'distribucion' ? (i) => rel.canales_distribucion[de.cd(i)]
          : q.agrupar === 'jurisdiccion' ? (i) => rel.provincias[D.prov[i]]
            : q.agrupar === 'bandera' ? (i) => rel.banderas[D.band[i]]
              : q.agrupar === 'negocio' ? (i) => rel.tipos_negocio[D.tn[i]]
                : () => null;
    const pasa = (i) =>
      !(distribucion && !distribucion.has(de.cd(i))) && !(canal && !canal.has(de.cc(i)))
      && !(fino && ((provincia && !provincia.has(D.prov[i])) || (bandera && !bandera.has(D.band[i])) || (negocio && !negocio.has(D.tn[i]))));
    const NOTA = 'Relevamiento de precios de la Secretaría de Energía (Res. 1104/2004). Canal de venta es a quién se le vende (al público, agro, transporte, reventa) y canal de distribución, si es mayorista o minorista.';

    if (!campo) {
      // volumen: se suma
      const acc = new Acumulador(tramos.length, ['a']);
      for (let i = 0; i < n; i++) {
        const cuales = tramosDe[de.mes(i)];
        if (!cuales || !pasa(i)) continue;
        let v = 0;
        for (const g of grados) v += de.w(g, i) || 0;
        if (v) for (const t of cuales) acc.sumar(grupoDe(i), t, { a: v });
      }
      return { acc, valor: (c) => c.a, notas: [NOTA, 'Es el volumen que declaran las bocas que informan precio: no es el total de ventas del país (ese está en las ventas de combustibles).'] };
    }
    // precio: el de cada mes, ponderado por el volumen que declaró cada boca
    const g = grados[0];
    const delMes = new Map();
    for (let i = 0; i < n; i++) {
      const mi = de.mes(i);
      if (!tramosDe[mi] || anomalos.has(rel.meses[mi])) continue;
      const w = de.w(g, i);
      const p = de.p(g, i);
      if (!w || !p || !pasa(i)) continue;
      ponderar(delMes, rel.meses[mi], grupoDe(i), p, w);
    }
    const { acc, promedio, decimales } = promediarMeses(delMes, tramos);
    const notas = ['Precio del relevamiento de la Secretaría de Energía (Res. 1104/2004), ponderado por el volumen que declaró cada boca. Canal de venta es a quién se le vende (al público, agro, transporte, reventa) y canal de distribución, si es mayorista o minorista.'];
    if (campo === 's') notas.push('El precio en el surtidor es el que informan las estaciones de servicio por la venta al público.');
    if (variosMeses(tramos)) notas.push(NOTA_PROMEDIO);
    const sinPrecio = MESES_SIN_PRECIO_DE_GASOIL.filter((m) => porMes.has(m));
    if (sinPrecio.length) notas.push(`Sin los precios de gas oil de ${sinPrecio.join(', ')}: en esos meses el relevamiento trae valores anómalos y el sitio no los usa.`);
    return { acc, valor: promedio, notas, m: { decimales } };
  },

  // Naftas, kerosene y gas oil grado 1 del mismo relevamiento, por canal (gasoil_productos.json: lo usa el Ranking de precios).
  relevamiento(q, ctx, tramos) {
    const D = ctx.bases?.productos;
    const rel = ctx.fuentesPrecio?.gasoilPrecios;
    if (!D || !rel) return SIN_BASE;
    const { prod, tipo } = METRICAS[q.metrica].relevado;
    const P = D[`p${tipo}_${prod}`];
    const W = D[`w${tipo}_${prod}`];
    if (!P || !W) return { error: 'El relevamiento no trae ese precio.' };
    const porMes = tramosPorMes(tramos);
    const tramosDe = D.meses.map((m) => porMes.get(m) ?? null);
    const anomalos = new Set([...MESES_SIN_PRECIO_DE_GASOIL, ...(MESES_ANOMALOS_DE_NAFTAS[`p${tipo}_${prod}`] ?? [])]);
    const distribucion = indices(rel.canales_distribucion, q.filtros?.distribucion);
    const canal = indices(D.canales_com, q.filtros?.canal);
    const negocio = indices(D.tipos_negocio, q.filtros?.negocio);
    const grupoDe = q.agrupar === 'canal' ? (i) => D.canales_com[D.cc[i]] : q.agrupar === 'distribucion' ? (i) => rel.canales_distribucion[D.cd[i]] : q.agrupar === 'negocio' ? (i) => D.tipos_negocio[D.tn[i]] : () => null;
    const delMes = new Map();
    for (let i = 0; i < D.mes.length; i++) {
      const mes = D.meses[D.mes[i]];
      if (!tramosDe[D.mes[i]] || anomalos.has(mes) || !P[i] || !W[i]) continue;
      if ((distribucion && !distribucion.has(D.cd[i])) || (canal && !canal.has(D.cc[i])) || (negocio && !negocio.has(D.tn[i]))) continue;
      ponderar(delMes, mes, grupoDe(i), P[i], W[i]);
    }
    const { acc, promedio, decimales } = promediarMeses(delMes, tramos);
    const notas = ['Precio del relevamiento de la Secretaría de Energía (Res. 1104/2004), ponderado por el volumen que declaró cada boca. De estos productos el relevamiento no se abre por provincia ni por bandera.'];
    if (variosMeses(tramos)) notas.push(NOTA_PROMEDIO);
    const sinPrecio = notaSinPrecio(anomalos, porMes);
    if (sinPrecio) notas.push(sinPrecio);
    return { acc, valor: promedio, notas, m: { decimales } };
  },

  // Precio en planta por terminal y por empresa (reventa a estaciones de servicio, sin impuestos).
  terminales(q, ctx, tramos) {
    const T = ctx.bases?.terminales;
    if (!T) return SIN_BASE;
    const m = METRICAS[q.metrica];
    const productos = new Set(m.enPlanta.map((id) => T.productos.findIndex((p) => p.id === id)));
    const porMes = tramosPorMes(tramos);
    const tramosDe = T.meses.map((mes) => porMes.get(mes) ?? null);
    const terminal = indices(T.terminales, q.filtros?.terminal);
    const empresa = indices(T.empresas, q.filtros?.despachante);
    const grupoDe = q.agrupar === 'terminal' ? (i) => T.terminales[T.ter[i]] : q.agrupar === 'despachante' ? (i) => T.empresas[T.emp[i]] : () => null;
    const pasa = (i) => productos.has(T.prod[i]) && !(terminal && !terminal.has(T.ter[i])) && !(empresa && !empresa.has(T.emp[i]));
    const notas = ['Precios de venta en planta por reventa a estaciones de servicio (Secretaría de Energía, Res. 1104/2004), sin impuestos, con las zonas exenta y no exenta ponderadas por volumen.'];
    if (!terminal) notas.push(`Entran todas las terminales. La página Márgenes abre sin ${T.excluidas.map((x) => lindoLugar(x)).join(', ')}.`);
    if (q.metrica === 'volumen_terminal') {
      const acc = new Acumulador(tramos.length, ['a']);
      for (let i = 0; i < T.mes.length; i++) {
        const cuales = tramosDe[T.mes[i]];
        if (cuales && T.v[i] && pasa(i)) for (const t of cuales) acc.sumar(grupoDe(i), t, { a: T.v[i] });
      }
      return { acc, valor: (c) => c.a, notas };
    }
    const excluidos = new Set(T.meses_excluidos);
    const delMes = new Map();
    for (let i = 0; i < T.mes.length; i++) {
      const mes = T.meses[T.mes[i]];
      if (!tramosDe[T.mes[i]] || excluidos.has(mes) || !T.p[i] || !T.v[i] || !pasa(i)) continue;
      ponderar(delMes, mes, grupoDe(i), T.p[i], T.v[i]);
    }
    const { acc, promedio, decimales } = promediarMeses(delMes, tramos);
    if (variosMeses(tramos)) notas.push(NOTA_PROMEDIO);
    const fuera = T.meses_excluidos.filter((x) => porMes.has(x));
    if (fuera.length) notas.push(`Sin los precios de ${fuera.join(', ')}: son los meses que deja afuera la página Márgenes.`);
    return { acc, valor: promedio, notas, m: { decimales } };
  },

  // Crack spread de refinación: la cuenta de la pestaña Gas oil de Márgenes, como abre la página
  // (precios de mercado del canal mayorista, crudo mitad Escalante y mitad Cañadón Seco, dólares por barril).
  refinacion(q, ctx, tramos) {
    const D = ctx.bases?.productos;
    const fuentes = ctx.fuentesPrecio;
    const ranking = fuentes?.gasoilRanking;
    if (!D || !ranking) return SIN_BASE;
    const m = METRICAS[q.metrica];
    const [a, b] = RATIOS[m.ratio];
    const tc = new Map(ranking.tc);
    const crudos = MEZCLA_DE_CRUDO.map(([id, , peso]) => [new Map(ranking.productos.find((p) => p.id === id)?.serie ?? []), peso]);
    const mezcla = new Map((ctx.corteMensual ?? []).map((c) => [c.fecha, c.real]));
    const bio = new Map((fuentes.evidencia?.precio_biodiesel ?? []).map((p) => [p.fecha, p.mediana]));
    const densidadBio = fuentes.densidadBio;
    const excluidos = new Set([...MESES_SIN_PRECIO_DE_GASOIL, ...Object.values(MESES_ANOMALOS_DE_NAFTAS).flat()]);
    const mayorista = fuentes.gasoilPrecios?.canales_distribucion?.indexOf('Mayorista') ?? 1;
    const porMes = tramosPorMes(tramos);
    // precio sin impuestos de cada mes, ponderado por volumen: gas oil grado 2 + 3 y naftas súper + premium
    const delMes = new Map(); // mes -> [Σ p×w gas oil, Σ w, Σ p×w naftas, Σ w]
    for (const [pc, wc, k] of [['pn_g2', 'wn_g2', 0], ['pn_g3', 'wn_g3', 0], ['pn_ns', 'wn_ns', 2], ['pn_np', 'wn_np', 2]]) {
      const P = D[pc];
      const W = D[wc];
      for (let i = 0; i < D.mes.length; i++) {
        const mes = D.meses[D.mes[i]];
        if (!porMes.has(mes) || D.cd[i] !== mayorista || !P[i] || !W[i]) continue;
        const x = delMes.get(mes) ?? delMes.set(mes, [0, 0, 0, 0]).get(mes);
        x[k] += P[i] * W[i];
        x[k + 1] += W[i];
      }
    }
    const acc = new Acumulador(tramos.length, ['suma', 'n']);
    for (const [mes, x] of delMes) {
      const cambio = tc.get(mes);
      if (excluidos.has(mes) || !cambio || !x[1] || !x[3]) continue;
      // el gas oil es el fósil: neto del biodiésel mezclado, con la mezcla real y el precio oficial (la fórmula del sitio)
      const gasoilL = x[0] / x[1];
      const mezclaReal = mezcla.get(mes);
      let fosil = gasoilL;
      if (mezclaReal) {
        if (bio.get(mes) === undefined || bio.get(mes) === null) continue;
        fosil = (gasoilL - mezclaReal * ((bio.get(mes) * densidadBio) / 1000)) / (1 - mezclaReal);
      }
      let crudo = 0;
      for (const [serie, peso] of crudos) crudo = crudo === null || serie.get(mes) === undefined || serie.get(mes) === null ? null : crudo + peso * serie.get(mes);
      if (crudo === null) continue;
      const enBarril = (pesosPorLitro) => ((pesosPorLitro / cambio) * 1000) / BARRILES_POR_M3;
      const crudoBbl = crudo / BARRILES_POR_M3;
      const crack = (a * enBarril(x[2] / x[3]) + b * enBarril(fosil) - (a + b) * crudoBbl) / (a + b);
      const valor = q.metrica.endsWith('_pct') ? (crudoBbl ? (crack / crudoBbl) * 100 : null) : crack;
      if (valor !== null) for (const i of porMes.get(mes)) acc.sumar(null, i, { suma: valor, n: 1 });
    }
    const [ra, rb] = [a + b, a];
    const notas = [
      `Crack spread ${ra}:${rb}:${b} = (${a} de naftas + ${b} de gas oil - ${a + b} de crudo) dividido ${a + b}, en dólares por barril${q.metrica.endsWith('_pct') ? ', como porcentaje del precio del crudo' : ''}. Es la cuenta de la pestaña Gas oil de la página Márgenes, tal como abre.`,
      `Precios sin impuestos del relevamiento de la Secretaría de Energía (Res. 1104/2004), canal mayorista: naftas súper y premium, y gas oil grado 2 y 3 neto del biodiésel que lleva mezclado. Crudo: ${MEZCLA_DE_CRUDO.map(([, nombre, peso]) => `${Math.round(peso * 100)}% ${nombre}`).join(' y ')}. En la página se pueden cambiar la mezcla de crudo, el canal y la fuente de precios.`,
    ];
    if (variosMeses(tramos)) notas.push('En un tramo de varios meses es el promedio simple de los valores de cada mes.');
    const fuera = [...excluidos].filter((x) => porMes.has(x)).sort();
    if (fuera.length) notas.push(`Sin ${fuera.join(', ')}: son los meses con precios anómalos del relevamiento, que la página deja afuera.`);
    return { acc, valor: (c) => (c.n > 0 ? c.suma / c.n : null), notas };
  },

  // El precio y el volumen de cada estación de servicio (un archivo por mes con todas las bocas relevadas).
  estaciones(q, ctx, tramos) {
    const R = ctx.bases?.retail;
    const rel = ctx.fuentesPrecio?.gasoilPrecios;
    if (!R || !rel) return SIN_BASE;
    const porMes = tramosPorMes(tramos);
    if ([...porMes.keys()].some((mes) => ctx.indice?.estaciones && mes >= ctx.indice.estaciones.desde && mes <= ctx.indice.estaciones.hasta && !ctx.bases[`mes:${mes}`])) return SIN_BASE;
    const bocas = bocasPorNumero(R);
    const provincia = indices(rel.provincias, q.filtros?.jurisdiccion);
    const bandera = indices(rel.banderas, q.filtros?.bandera);
    const localidad = q.filtros?.poblacion?.length ? new Set(q.filtros.poblacion.map(normLugar)) : null;
    const minorista = rel.canales_distribucion.indexOf('Minorista');
    const deVolumen = q.metrica === 'volumen_estacion';
    const g = q.metrica === 'precio_estacion_g3' ? 3 : 2;
    const anomalos = new Set(MESES_SIN_PRECIO_DE_GASOIL);
    const grupoDe = (nro, boca, band) =>
      q.agrupar === 'estacion' ? String(nro)
        : q.agrupar === 'poblacion' ? `${lindoLugar(boca[4])} (${PROVINCIA_TXT[rel.provincias[boca[3]]] ?? lindoLugar(rel.provincias[boca[3]])})`
          : q.agrupar === 'jurisdiccion' ? rel.provincias[boca[3]]
            : q.agrupar === 'bandera' ? rel.banderas[band]
              : null;
    const acc = new Acumulador(tramos.length, ['a']);
    const delMes = new Map();
    let malCargados = 0;
    for (const [mes, cuales] of porMes) {
      const M = ctx.bases[`mes:${mes}`];
      if (!M || (!deVolumen && anomalos.has(mes))) continue;
      const P = M[`s${g}`];
      const W = M[`w${g}`];
      const mediana = deVolumen ? null : medianaDelMes(M, g);
      for (let i = 0; i < M.boca.length; i++) {
        const boca = bocas.get(M.boca[i]);
        if (!boca) continue;
        if ((provincia && !provincia.has(boca[3])) || (bandera && !bandera.has(M.band[i])) || (localidad && !localidad.has(normLugar(boca[4])))) continue;
        if (deVolumen) {
          const v = M.cd[i] === minorista ? (M.w2[i] || 0) + (M.w3[i] || 0) : 0;
          if (v) for (const t of cuales) acc.sumar(grupoDe(M.boca[i], boca, M.band[i]), t, { a: v });
        } else if (P[i] && W[i]) {
          const precio = P[i] / 100;
          if (precio < mediana / 2 || precio > mediana * 2) malCargados += 1;
          else ponderar(delMes, mes, grupoDe(M.boca[i], boca, M.band[i]), precio, W[i]);
        }
      }
    }
    const notas = ['Relevamiento de precios de la Secretaría de Energía (Res. 1104/2004): lo que informó cada boca de expendio. La bandera es la del mes en que informó.'];
    if (deVolumen) return { acc, valor: (c) => c.a, notas: [...notas, 'Volumen vendido al público (canal minorista), gas oil grado 2 y grado 3.'] };
    const r = promediarMeses(delMes, tramos);
    notas.push('Precio en el surtidor, ponderado por el volumen de cada boca.');
    if (malCargados) notas.push(`No ${malCargados === 1 ? 'entra 1 precio que parece mal cargado' : `entran ${malCargados} precios que parecen mal cargados`} (menos de la mitad o más del doble de la mediana del país en ese mes; por ejemplo, 2,38 pesos por litro en lugar de 2.380).`);
    if (variosMeses(tramos)) notas.push(NOTA_PROMEDIO, 'Cada estación promedia solo los meses en que informó: con precios que suben, la que informó solo los últimos meses queda más arriba. Para comparar estaciones conviene pedir un solo mes.');
    const sinPrecio = notaSinPrecio(anomalos, porMes);
    if (sinPrecio) notas.push(sinPrecio);
    return { acc: r.acc, valor: r.promedio, notas, m: { decimales: r.decimales } };
  },
};
