// Piezas compartidas por las secciones del mercado de gas oil que abren el
// relevamiento SE 1104 con la misma apertura que Precio surtidor: el estado de
// los nueve filtros y la carga de los datos finos (useRelevamiento), la fila de
// filtros, el encabezado dentro del bloque fijo y la fila de cajas
// desplegables cuyos cuerpos abren debajo (estructura aprobada por HDO el
// 16/09/2026 para Precio surtidor y extendida a Estructura del mercado y
// Minorista y mayorista).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MESES, MESES_ANOMALOS, MESES_CON_PRECIO, ULTIMO_MES, IDX_MES, PROVINCIAS, BANDERAS, CANALES_COM, TIPOS_NEGOCIO,
  TIPOS_PRECIO, tipoPrecio, convertir, ponderarCol, sumarCol, cargarRetail, cargarParte, cargarMes,
  fmtPrecio, variacion, nombreProvincia, PERIODOS_PRESIDENCIA,
} from '../../lib/gasoil.js';
import { fmt } from '../../lib/format.js';

export const TODAS = 'todas';
// Aviso para la nota al pie de las páginas con precios de gas oil
export const NOTA_MESES_EXCLUIDOS = `Sin los precios de gas oil de ${[...MESES_ANOMALOS].map(fmt.monthShort).join(', ')}: el relevamiento trae valores anómalos en esos meses (los volúmenes sí se muestran).`;
export const RANGOS = [['12m', '12 m'], ['5a', '5 a'], ['10a', '10 a'], ['todo', 'Todo']];
// Tipos de negocio que el workbook selecciona por defecto en el minorista
export const TIPOS_RETAIL = new Set([
  'Bocas de expendio (venta por menor) Combustibles Líquidos + PRVE',
  'Bocas de expendio (venta por menor) Combustibles líquidos únicamente',
  'Bocas de expendio (venta por menor) Duales (líquidos + GLPA)',
  'Bocas de expendio (venta por menor) Duales (líquidos + GNC)',
  'Bocas de expendio (venta por menor) Sólo GNC',
  'Estación de servicio',
]);
export const CC_PUBLICO = CANALES_COM.indexOf('Al público');
// Provincias del desplegable ('N/D' no tiene volumen en toda la serie) y sus
// selecciones prearmadas. "Sin Zona Fría" deja afuera las cinco provincias
// que definió HDO (29/09/2026); cada sección abre con todas tildadas.
export const PROVINCIAS_FILTRO = PROVINCIAS.filter((p) => p !== 'N/D');
const ZONA_FRIA = new Set(['NEUQUEN', 'RIO NEGRO', 'CHUBUT', 'SANTA CRUZ', 'TIERRA DEL FUEGO']);
export const SIN_ZONA_FRIA = PROVINCIAS_FILTRO.filter((p) => !ZONA_FRIA.has(p));
export const ROTULO_SIN_ZONA_FRIA = 'Sin Zona Fría';
// Acciones de un desplegable: [rótulo, opciones que deja tildadas (null = todas), ayuda]
const ACCIONES_TODOS = [['Todos', null], ['Ninguno', []]];
export const ACCIONES_PROVINCIA = [
  ['Todas', PROVINCIAS_FILTRO],
  [ROTULO_SIN_ZONA_FRIA, SIN_ZONA_FRIA, 'Todas menos Neuquén, Río Negro, Chubut, Santa Cruz y Tierra del Fuego'],
  ['Ninguna', []],
];
export const mismas = (set, lista) => set.size === lista.length && lista.every((p) => set.has(p));
// Búsqueda de operadores: sin tildes ni mayúsculas
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TOPE_OPERADORES = 60; // opciones sin tildar que lista a la vez el desplegable de operadores o de CUIT

// Las filas de los operadores y los CUIT elegidos (`cumple`), de las
// particiones que las traen, en un solo juego de columnas ordenado por mes
// como cada partición
function juntarPartes(partes, columnas, cumple) {
  const filas = [];
  partes.forEach((d, j) => {
    for (let i = 0; i < d.op.length; i++) if (cumple(d, i)) filas.push([d.mes[i], j, i]);
  });
  if (partes.length > 1) filas.sort((x, y) => x[0] - y[0]);
  const datos = {};
  for (const c of columnas) datos[c] = filas.map(([, j, i]) => partes[j][c][i]);
  return datos;
}

/**
 * Estado de los nueve filtros del relevamiento y carga de los datos finos
 * (public/data/gasoil_retail.json; con operadores o estación, sus particiones
 * por boca). Devuelve el estado, los manejadores, los predicados de filtro sobre
 * el índice de fila y las etiquetas que describen la selección.
 *
 * Provincia es multi-selección: con las 24 tildadas no hay filtro (todo el
 * país); con menos, todo se calcula sobre el conjunto tildado. Operador
 * también (HDO, 21/12/2026): sin ninguno tildado son todos; con uno o más,
 * los tildados se tratan como un solo grupo (los volúmenes se suman y los
 * precios se ponderan por el volumen de todas sus bocas). CUIT es igual
 * (HDO, 21/12/2026) y trae la empresa entera aunque figure con varios nombres
 * de operador; con operadores y CUIT tildados a la vez queda lo que cumple
 * las dos cosas, como con los demás filtros.
 *
 *   modo 'surtidor' (tablero PRECIO SURTIDOR): arranca en minorista, seis tipos
 *        de bocas/estación, al público y precio surtidor; al cambiar el canal de
 *        distribución ajusta tipos y canal de comercialización como el workbook.
 *   modo 'abierto' (Estructura, Minorista y mayorista): arranca con todo el
 *        mercado (ambos canales, todos los tipos y canales, precio sin
 *        impuestos) y cada filtro se mueve solo.
 *   conMes: carga además las bocas relevadas del mes (mapa de estaciones).
 *
 * En todos los modos, el precio surtidor solo existe al público: al salir de
 * ese canal el tipo de precio salta a "con impuestos" (precio final del
 * workbook).
 */
export function useRelevamiento({ modo = 'surtidor', conMes = false } = {}) {
  const abierto = modo === 'abierto';
  const [D, setD] = useState(null);
  const [error, setError] = useState(null);
  const [mes, setMes] = useState(ULTIMO_MES);
  const [tipoId, setTipoId] = useState(abierto ? 'sin_imp' : 'surtidor');
  const [cd, setCd] = useState(abierto ? 'ambos' : '0'); // '0' minorista · '1' mayorista · 'ambos'
  const [tipos, setTipos] = useState(() => new Set(abierto ? TIPOS_NEGOCIO : TIPOS_NEGOCIO.filter((t) => TIPOS_RETAIL.has(t))));
  const [cc, setCc] = useState(!abierto && CC_PUBLICO >= 0 ? String(CC_PUBLICO) : TODAS);
  const [bandera, setBandera] = useState(TODAS);
  const [operadores, setOperadores] = useState(() => new Set()); // índices en D.operadores; vacío = todos
  const [cuits, setCuits] = useState(() => new Set()); // índices en D.cuits; vacío = todos
  const [boca, setBoca] = useState(null);         // nro de inscripción de la estación
  const [provincias, setProvincias] = useState(() => new Set(PROVINCIAS_FILTRO)); // provincias tildadas: abre con todas
  const [baseProv, setBaseProv] = useState(PROVINCIAS_FILTRO); // adonde vuelve el mapa al soltar: Todas o Sin Zona Fría
  const [parte, setParte] = useState(null);       // { clave, datos }: filas por boca de los operadores y CUIT elegidos
  const [mesDatos, setMesDatos] = useState(null); // { f, datos }: bocas relevadas en el mes elegido

  useEffect(() => {
    if (!conMes) return undefined;
    let vivo = true;
    cargarMes(mes).then((datos) => { if (vivo) setMesDatos({ f: mes, datos }); }).catch((e) => setError(e.message));
    return () => { vivo = false; };
  }, [mes, conMes]);

  useEffect(() => {
    cargarRetail().then(setD).catch((e) => setError(e.message));
  }, []);

  // Particiones de los operadores elegidos (o del operador de la estación
  // elegida) o, sin operadores, las de los operadores de los CUIT elegidos:
  // se bajan las que hagan falta y se juntan las filas que cumplen
  const opClave = useMemo(() => [...operadores].sort((x, y) => x - y).join(','), [operadores]);
  const cuitClave = useMemo(() => [...cuits].sort((x, y) => x - y).join(','), [cuits]);
  const selClave = `${opClave}|${cuitClave}`;
  const conOperador = operadores.size > 0;
  const conCuit = cuits.size > 0;
  const porBoca = conOperador || conCuit; // los datos vienen por boca, no del cruce general
  useEffect(() => {
    if (!porBoca || !D) return undefined;
    let vivo = true;
    const ops = conOperador ? [...operadores] : [...cuits].flatMap((c) => D.cuits[c][2]);
    const ks = [...new Set(ops.map((o) => o % D.partes))];
    const cumple = (d, i) => (!conOperador || operadores.has(d.op[i])) && (!conCuit || cuits.has(d.cuit[i]));
    Promise.all(ks.map(cargarParte))
      .then((partes) => { if (vivo) setParte({ clave: selClave, datos: juntarPartes(partes, D.partes_columnas, cumple) }); })
      .catch((e) => setError(e.message));
    return () => { vivo = false; };
  }, [selClave, D]);

  const tipo = tipoPrecio(tipoId);
  const mi = IDX_MES.get(mes);
  const bi = bandera === TODAS ? null : BANDERAS.indexOf(bandera);
  // Con todas las provincias tildadas no hay filtro: provIdx queda en null
  const conProvincias = provincias.size < PROVINCIAS_FILTRO.length;
  const provIdx = useMemo(
    () => (conProvincias ? new Set([...provincias].map((p) => PROVINCIAS.indexOf(p))) : null),
    [provincias, conProvincias],
  );
  const cdN = cd === 'ambos' ? null : Number(cd);
  const ccN = cc === TODAS ? null : Number(cc);
  const tiposIdx = useMemo(() => new Set(TIPOS_NEGOCIO.map((t, i) => (tipos.has(t) ? i : -1)).filter((i) => i >= 0)), [tipos]);

  const OPERADORES = D?.operadores || [];
  const BOCAS = useMemo(() => new Map((D?.bocas || []).map((b) => [b[0], b])), [D]);
  const CUITS = D?.cuits || []; // [cuit, operador principal, operadores con ese cuit]
  // Opciones de los desplegables: [rótulo, índice, texto donde se busca,
  // comienzos que suben la opción al principio]. Operadores por orden
  // alfabético; los CUIT, por el nombre de su operador principal, y se
  // encuentran por el número (con o sin guiones) o por cualquiera de sus nombres
  const operadoresOrden = useMemo(
    () => OPERADORES.map((n, i) => [n, i, sinTildes(n), [sinTildes(n)]]).sort((x, y) => x[0].localeCompare(y[0])), [OPERADORES],
  );
  const cuitsOrden = useMemo(() => CUITS.map(([c, principal, ops], i) => {
    const corrido = c.replace(/-/g, '');
    const nombre = OPERADORES[principal] || '';
    return [
      `${c} · ${nombre}${ops.length > 1 ? ` (${ops.length} nombres)` : ''}`, i,
      sinTildes(`${c} ${corrido} ${ops.map((o) => OPERADORES[o]).join(' ')}`), [c, corrido, sinTildes(nombre)],
    ];
  }).sort((x, y) => x[3][2].localeCompare(y[3][2])), [CUITS, OPERADORES]);
  // Datos efectivos: el cruce general o, con operadores/CUIT/estación, sus filas por boca
  const DX = porBoca ? (parte && parte.clave === selClave ? parte.datos : null) : D;
  const listo = DX != null;

  // Opciones disponibles según el canal de distribución elegido
  const disponibles = useMemo(() => {
    const tn = new Set();
    const ccs = new Set();
    if (D) {
      for (let i = 0; i < D.mes.length; i++) {
        if (cdN != null && D.cd[i] !== cdN) continue;
        tn.add(D.tn[i]);
        ccs.add(D.cc[i]);
      }
    }
    return { tipos: [...tn].map((i) => TIPOS_NEGOCIO[i]).sort(), canales: [...ccs].map((i) => CANALES_COM[i]).sort() };
  }, [D, cdN]);

  const cambiarCd = (v) => {
    setCd(v);
    if (!abierto) {
      // Minorista: bocas y estaciones (default del workbook); mayorista: todos los tipos
      if (v === '0') setTipos(new Set(TIPOS_NEGOCIO.filter((t) => TIPOS_RETAIL.has(t))));
      else setTipos(new Set(TIPOS_NEGOCIO));
      if (v === '1') setCc(TODAS);
      else setCc(CC_PUBLICO >= 0 ? String(CC_PUBLICO) : TODAS);
    }
    // El surtidor solo existe al público: fuera de ese canal, "precio final"
    // del workbook = precio con impuestos
    if (v === '1' && tipoId === 'surtidor') setTipoId('con_imp');
  };
  const cambiarCc = (v) => {
    setCc(v);
    if (v !== String(CC_PUBLICO) && tipoId === 'surtidor') setTipoId('con_imp');
  };
  // Cambiar los operadores o los CUIT tildados suelta la estación elegida
  const cambiarOperadores = (n) => {
    setOperadores(n);
    setBoca(null);
  };
  const cambiarCuits = (n) => {
    setCuits(n);
    setBoca(null);
  };
  // Clic en una estación del mapa: si su operador ya está tildado (o solo hay
  // CUIT tildados, y la estación es de uno de ellos) se conserva la
  // selección; si no, queda su operador solo
  const elegirBoca = (id) => {
    if (id === boca) {
      setBoca(null);
      return;
    }
    const b = BOCAS.get(id);
    if (!b) return;
    setBoca(id);
    if (conOperador ? !operadores.has(b[1]) : !conCuit) setOperadores(new Set([b[1]]));
  };
  // La base es la última selección prearmada que quedó tildada (Todas o Sin Zona Fría)
  const cambiarProvincias = (n) => {
    setProvincias(n);
    if (mismas(n, PROVINCIAS_FILTRO)) setBaseProv(PROVINCIAS_FILTRO);
    else if (mismas(n, SIN_ZONA_FRIA)) setBaseProv(SIN_ZONA_FRIA);
  };
  // Clic en el mapa: desde la base deja solo esa provincia; con una selección
  // propia la suma o la saca. Clic afuera (null) o sacar la última vuelve a la base.
  const enBase = mismas(provincias, baseProv);
  const elegirProvincia = (p) => {
    if (p == null) {
      if (!enBase) setProvincias(new Set(baseProv));
      return;
    }
    if (enBase) {
      setProvincias(new Set([p]));
      return;
    }
    const n = new Set(provincias);
    if (n.has(p)) n.delete(p); else n.add(p);
    cambiarProvincias(n.size ? n : new Set(baseProv));
  };

  // Filtros combinables sobre el índice de fila
  // (con operadores o CUIT, DX ya trae solo las filas de los tildados)
  const fBase = (i) => !porBoca || boca == null || DX.boca[i] === boca;
  const fCanal = (i) => fBase(i) && (cdN == null || DX.cd[i] === cdN) && tiposIdx.has(DX.tn[i]) && (ccN == null || DX.cc[i] === ccN);
  const fBand = (i) => bi == null || DX.band[i] === bi;
  const fProv = (i) => provIdx == null || provIdx.has(DX.prov[i]);
  const fMes = (i) => DX.mes[i] === mi;
  const conv = (v, f = mes) => convertir(v, f, tipo);
  const claves = [DX, mi, cdN, tiposIdx, ccN, bi, provIdx, tipo, selClave, boca];

  // Banderas con datos en el mes para la selección de canales (opciones del filtro)
  const banderasMes = useMemo(() => {
    if (!listo) return [];
    const m = ponderarCol(DX, (i) => fMes(i) && fCanal(i), (i) => DX.band[i], tipo.campo, 2);
    // Mes sin precios (los excluidos por anómalos): las banderas con volumen
    if (!m.size) return [...sumarCol(DX, (i) => fMes(i) && fCanal(i), (i) => DX.band[i], 2).entries()].sort((a, b) => b[1] - a[1]).map(([b]) => BANDERAS[b]);
    return [...m.entries()].sort((a, b) => b[1].w - a[1].w).map(([b]) => BANDERAS[b]);
  }, claves);

  const etiquetaCanal = `${cd === 'ambos' ? 'minorista y mayorista' : cd === '0' ? 'minorista' : 'mayorista'}${ccN != null ? ` · ${CANALES_COM[ccN].toLowerCase()}` : ''}`;
  const bocaSel = boca != null ? BOCAS.get(boca) : null;
  // Provincias elegidas, en el orden del desplegable: vacío sin filtro, los
  // nombres hasta tres y la cantidad si son más (en el botón, desde dos);
  // la selección prearmada lleva su nombre
  const elegidas = PROVINCIAS_FILTRO.filter((p) => provincias.has(p)).map(nombreProvincia);
  const cuantas = mismas(provincias, SIN_ZONA_FRIA) ? ROTULO_SIN_ZONA_FRIA
    : elegidas.length ? `${elegidas.length} provincias` : 'Ninguna provincia';
  const etiquetaProvincias = !conProvincias ? '' : elegidas.length >= 1 && elegidas.length <= 3 ? elegidas.join(' + ') : cuantas;
  const resumenProvincias = !conProvincias ? 'Todo el país' : elegidas.length === 1 ? elegidas[0] : cuantas;
  // Operadores tildados, por orden alfabético: los nombres hasta tres y la
  // cantidad si son más (en el botón, desde dos), como las provincias
  const nombresOp = useMemo(
    () => (OPERADORES.length ? [...operadores].map((o) => OPERADORES[o]).sort((x, y) => x.localeCompare(y)) : []),
    [operadores, OPERADORES],
  );
  const cuantosOp = `${fmt.int(operadores.size)} operadores`;
  const etiquetaOperadores = !conOperador ? '' : nombresOp.length && nombresOp.length <= 3 ? nombresOp.join(' + ') : cuantosOp;
  const resumenOperadores = !conOperador ? 'Todos' : nombresOp.length === 1 ? nombresOp[0] : cuantosOp;
  // CUIT tildados: uno solo va con el nombre de su operador principal; hasta
  // tres, los números; si son más, la cantidad
  const numerosCuit = useMemo(() => (CUITS.length ? [...cuits].map((c) => CUITS[c][0]).sort() : []), [cuits, CUITS]);
  const cuantosCuit = `${fmt.int(cuits.size)} CUIT`;
  const unCuit = cuits.size === 1 && CUITS.length ? CUITS[[...cuits][0]] : null;
  const etiquetaCuits = !conCuit ? '' : unCuit ? `CUIT ${unCuit[0]} (${OPERADORES[unCuit[1]]})`
    : numerosCuit.length && numerosCuit.length <= 3 ? `CUIT ${numerosCuit.join(' + ')}` : cuantosCuit;
  const resumenCuits = !conCuit ? 'Todos' : unCuit ? unCuit[0] : cuantosCuit;
  // Lo elegido en Operador y en CUIT, para los carteles de carga y el mapa
  const etiquetaEmpresas = [etiquetaOperadores, etiquetaCuits].filter(Boolean).join(' · ');
  const etiquetaFiltro = [
    bandera !== TODAS && bandera,
    etiquetaEmpresas,
    bocaSel && `${bocaSel[5]}, ${bocaSel[4]}`,
    etiquetaProvincias,
  ].filter(Boolean).join(' · ');
  const ambito = bocaSel ? 'Estación' : !porBoca ? 'País'
    : conOperador && conCuit ? 'Operador y CUIT'
      : conOperador ? (operadores.size === 1 ? 'Operador' : cuantosOp)
        : cuits.size === 1 ? 'CUIT' : cuantosCuit;
  // Ámbito de los valores que responden al filtro de provincia: "País" solo con todas tildadas
  const ambitoProv = ambito === 'País' && conProvincias ? etiquetaProvincias : ambito;
  const resumenTipos = tipos.size === disponibles.tipos.length || tipos.size >= TIPOS_NEGOCIO.length
    ? 'Todos los tipos'
    : `${[...tipos].filter((t) => disponibles.tipos.includes(t)).length} de ${disponibles.tipos.length} tipos`;
  const mesAnterior = mi > 0 ? MESES[mi - 1] : null;

  return {
    D, DX, listo, error, OPERADORES, BOCAS, operadoresOrden, disponibles, resumenTipos, banderasMes,
    mes, setMes, mi, mesAnterior, tipoId, setTipoId, tipo, cd, cambiarCd, cdN, tipos, setTipos, tiposIdx,
    cc, cambiarCc, ccN, bandera, setBandera, bi, operadores, cambiarOperadores, conOperador, opClave,
    etiquetaOperadores, resumenOperadores, cuits, cambiarCuits, conCuit, cuitsOrden, resumenCuits, etiquetaCuits,
    porBoca, selClave, etiquetaEmpresas,
    boca, elegirBoca, bocaSel, mesDatos,
    provincias, cambiarProvincias, provIdx, conProvincias, elegirProvincia, etiquetaProvincias, resumenProvincias,
    fBase, fCanal, fBand, fProv, fMes, conv, claves, etiquetaCanal, etiquetaFiltro, ambito, ambitoProv,
  };
}

/** Estado de las cajas desplegables: cuáles están abiertas y cómo alternarlas. */
export function useCajas(inicial) {
  const [abiertos, setAbiertos] = useState(inicial);
  const alternar = (k) => setAbiertos((a) => ({ ...a, [k]: !a[k] }));
  return [abiertos, alternar];
}

/**
 * Fila única de los nueve filtros del relevamiento, con el título arriba
 * alineado al borde del control (orden del tablero PRECIO SURTIDOR).
 */
export function FiltrosRelevamiento({ F, sinTipoPrecio = false, sinMes = false, tiposPrecio = TIPOS_PRECIO, soloMesesConPrecio = false }) {
  const {
    mes, setMes, tipoId, setTipoId, cd, cambiarCd, disponibles, tipos, setTipos, resumenTipos,
    cc, cambiarCc, bandera, setBandera, banderasMes, operadores, cambiarOperadores, resumenOperadores, operadoresOrden,
    cuits, cambiarCuits, resumenCuits, cuitsOrden,
    provincias, cambiarProvincias, resumenProvincias,
  } = F;
  return (
    <div className={`go-filtros go-filtros-rel${sinTipoPrecio ? ' go-filtros-7' : ''}${sinMes ? ' go-filtros-sin-mes' : ''}`}>
      {/* Precios comparados no elige un mes: el intervalo va aparte */}
      {!sinMes && (
        <div className="go-filtro go-f-mes">
          <label htmlFor="go-mes">Mes</label>
          <select id="go-mes" className="empresa-select" value={mes} onChange={(e) => setMes(e.target.value)}>
            {[...(soloMesesConPrecio ? MESES_CON_PRECIO : MESES)].reverse().map((f) => <option key={f} value={f}>{fmt.monthShort(f)}</option>)}
          </select>
        </div>
      )}
      {!sinTipoPrecio && (
        <div className="go-filtro go-f-tipo">
          <label htmlFor="go-tipo">Tipo de precio</label>
          <select id="go-tipo" className="empresa-select" value={tipoId} onChange={(e) => setTipoId(e.target.value)}>
            {tiposPrecio.map((t) => <option key={t.id} value={t.id}>{tiposPrecio === TIPOS_PRECIO ? `${t.label} [${t.unidad}]` : t.label}</option>)}
          </select>
        </div>
      )}
      <div className="go-filtro go-f-cd">
        <label htmlFor="go-cd">Canal de distribución</label>
        <select id="go-cd" className="empresa-select" value={cd} onChange={(e) => cambiarCd(e.target.value)}>
          <option value="0">Minorista</option>
          <option value="1">Mayorista</option>
          <option value="ambos">Ambos</option>
        </select>
      </div>
      <div className="go-filtro go-f-tipos">
        <span className="go-filtro-label">Tipo de negocio</span>
        <DropdownMulti opciones={disponibles.tipos} seleccion={tipos} resumen={resumenTipos} onCambiar={setTipos} />
      </div>
      <div className="go-filtro go-f-cc">
        <label htmlFor="go-cc">Canal de comercialización</label>
        <select id="go-cc" className="empresa-select" value={cc} onChange={(e) => cambiarCc(e.target.value)}>
          <option value={TODAS}>Todos los canales</option>
          {disponibles.canales.map((c) => <option key={c} value={String(CANALES_COM.indexOf(c))}>{c}</option>)}
        </select>
      </div>
      <div className="go-filtro go-f-band">
        <label htmlFor="go-bandera">Bandera</label>
        <select id="go-bandera" className="empresa-select" value={bandera} onChange={(e) => setBandera(e.target.value)}>
          <option value={TODAS}>Todas</option>
          {/* la elegida siempre figura, aunque llegue por un clic del Sankey y no tenga precio en el mes */}
          {bandera !== TODAS && !banderasMes.includes(bandera) && <option value={bandera}>{bandera}</option>}
          {banderasMes.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>
      <div className="go-filtro go-f-op">
        <span className="go-filtro-label">Operador</span>
        <DropdownBuscable id="go-op" opciones={operadoresOrden} seleccion={operadores} resumen={resumenOperadores} onCambiar={cambiarOperadores} textos={TEXTOS_OPERADOR} />
      </div>
      <div className="go-filtro go-f-cuit">
        <span className="go-filtro-label">CUIT</span>
        <DropdownBuscable id="go-cuit" opciones={cuitsOrden} seleccion={cuits} resumen={resumenCuits} onCambiar={cambiarCuits} textos={TEXTOS_CUIT} />
      </div>
      <div className="go-filtro go-f-prov">
        <span className="go-filtro-label">Provincia</span>
        <DropdownMulti
          opciones={PROVINCIAS_FILTRO} seleccion={provincias} resumen={resumenProvincias} onCambiar={cambiarProvincias}
          rotulo={nombreProvincia} acciones={ACCIONES_PROVINCIA} clase="go-prov-panel"
        />
      </div>
    </div>
  );
}

/**
 * Presidencia como ventana de los gráficos (HDO, 12/10/2026): va junto a los
 * botones 12 m / 5 a / 10 a / Todo; elegir una pone su período (diciembre del
 * año que asume a noviembre del que termina) como rango y, en las páginas de
 * Ventas, lleva el Mes al último de ese período. Un botón de rango la suelta.
 */
export function SelectorPresidencia({ rango, onElegir }) {
  const activa = PERIODOS_PRESIDENCIA.find((p) => p.id === rango)?.id || '';
  return (
    <select className="empresa-select go-presidencia-grafico" value={activa} onChange={(e) => e.target.value && onElegir(e.target.value)} aria-label="Presidencia">
      <option value="">Presidencia…</option>
      {PERIODOS_PRESIDENCIA.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {fmt.monthShort(p.desde)} a {fmt.monthShort(p.hasta)}</option>)}
    </select>
  );
}

/** Fila de cajas al mismo nivel: título, detalle de dos líneas como máximo y flecha. */
export function Cajas({ cajas, abiertos, alternar }) {
  return (
    <div className={`go-desplegables go-desplegables-${cajas.length === 5 ? 5 : 4}`}>
      {cajas.map((c) => (
        <button
          key={c.id} type="button" className={`go-desplegable-boton ${abiertos[c.id] ? 'abierto' : ''}`}
          onClick={() => alternar(c.id)} aria-expanded={!!abiertos[c.id]}
        >
          <span className="chart-card-title">{c.titulo}</span>
          <span className="chart-card-subtitle">{c.detalle}</span>
          <span className="go-desplegable-flecha">{abiertos[c.id] ? '▴' : '▾'}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Bloque fijo de la sección: encabezado, fila de filtros y fila de cajas.
 * Queda pegado bajo la sub-nav al scrollear; los cuerpos de las cajas los
 * dibuja cada sección debajo, en el mismo orden que las cajas. Las secciones
 * de volumen van sin el filtro de tipo de precio; las de precio, sin los
 * meses excluidos en el selector de mes (soloMesesConPrecio).
 */
export function BloqueFijo({ seccion, tituloDefault, F, cajas, abiertos, alternar, sinTipoPrecio = false, soloMesesConPrecio = false }) {
  return (
    <div className="go-sticky">
      <p className="section-kicker">Mercado Gas Oil</p>
      <h2>{seccion?.title ?? tituloDefault}</h2>
      {seccion?.intro && <p className="section-intro">{seccion.intro}</p>}
      <FiltrosRelevamiento F={F} sinTipoPrecio={sinTipoPrecio} soloMesesConPrecio={soloMesesConPrecio} />
      <Cajas cajas={cajas} abiertos={abiertos} alternar={alternar} />
    </div>
  );
}

/**
 * Dropdown multi-selección con casillas (mismo estilo que los sectores de gas
 * oil), para tipos de negocio y provincias. `rotulo` da el texto de cada
 * opción; `acciones` son las selecciones prearmadas de arriba del panel;
 * `clase` es la del panel.
 */
export function DropdownMulti({
  opciones, seleccion, resumen, onCambiar, rotulo = (t) => t, acciones = ACCIONES_TODOS, clase = 'go-tipos-panel',
  grupos = null, // [{ titulo, opciones }]: las casillas agrupadas con un título (Productos del ranking)
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [abierto]);
  const toggle = (t) => {
    const n = new Set(seleccion);
    if (n.has(t)) n.delete(t); else n.add(t);
    onCambiar(n);
  };
  const casilla = (t) => (
    <label key={t} className="mh-dropdown-item">
      <input type="checkbox" checked={seleccion.has(t)} onChange={() => toggle(t)} />
      <span>{rotulo(t)}</span>
    </label>
  );
  return (
    <div className="mh-dropdown" ref={ref}>
      <button type="button" className={`empresa-select mh-dropdown-boton ${abierto ? 'abierto' : ''}`}
        onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}>
        <span>{resumen}</span><span className="mh-dropdown-caret">▾</span>
      </button>
      {abierto && (
        <div className={`mh-dropdown-panel ${clase}`} style={{ '--filas': Math.ceil(opciones.length / 2) }}>
          <div className="go-tipos-acciones">
            {acciones.map(([nombre, lista, ayuda]) => (
              <button key={nombre} type="button" title={ayuda} onClick={() => onCambiar(new Set(lista || opciones))}>{nombre}</button>
            ))}
          </div>
          {grupos ? (
            <div className="go-grupos">
              {grupos.map((g) => (
                <div key={g.titulo} className="go-grupo">
                  <div className="go-grupo-titulo">{g.titulo}</div>
                  {g.opciones.map(casilla)}
                </div>
              ))}
            </div>
          ) : opciones.map(casilla)}
        </div>
      )}
    </div>
  );
}

const TEXTOS_OPERADOR = {
  buscar: (n) => `Buscar entre ${fmt.int(n)} operadores`, rotulo: 'Buscar operador', quitar: 'Volver a todos los operadores',
  ninguno: 'Ningún operador con ese nombre.', noMas: 'No hay más operadores con ese nombre.', acotar: 'escribí parte del nombre para acotar.',
};
const TEXTOS_CUIT = {
  buscar: (n) => `Buscar entre ${fmt.int(n)} CUIT: número o nombre`, rotulo: 'Buscar CUIT', quitar: 'Volver a todos los CUIT',
  ninguno: 'Ningún CUIT con ese número o nombre.', noMas: 'No hay más CUIT con ese número o nombre.', acotar: 'escribí el número o parte del nombre para acotar.',
};

/**
 * Operador y CUIT: multi-selección con casillas como los demás, pero con caja
 * de búsqueda porque son miles. Arriba quedan siempre los tildados; debajo,
 * los que coinciden con lo escrito (todas las palabras, sin tildes ni
 * mayúsculas; primero los que empiezan así), hasta TOPE_OPERADORES. Sin
 * ninguno tildado no hay filtro. La cruz del botón los suelta a todos.
 * `opciones` = [rótulo, índice, texto donde se busca, comienzos], ya
 * ordenadas; `seleccion` = índices tildados; `textos` = los carteles.
 */
export function DropdownBuscable({ id, opciones, seleccion, resumen, onCambiar, textos }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const cerrar = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    };
    const tecla = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  const tildados = useMemo(() => opciones.filter(([, i]) => seleccion.has(i)), [opciones, seleccion]);
  // Primero los que empiezan con lo escrito ("ypf s" trae YPF S.A. antes que
  // las estaciones de servicio YPF); el resto, en el orden de las opciones
  const coinciden = useMemo(() => {
    const hay = opciones.filter(([, i, b]) => !seleccion.has(i) && palabras.every((p) => b.includes(p)));
    const inicio = palabras.join(' ');
    if (!inicio) return hay;
    const empieza = ([, , , comienzos]) => comienzos.some((c) => c.startsWith(inicio));
    return [...hay.filter(empieza), ...hay.filter((o) => !empieza(o))];
  }, [opciones, seleccion, texto]);
  const toggle = (i) => {
    const n = new Set(seleccion);
    if (n.has(i)) n.delete(i); else n.add(i);
    onCambiar(n);
  };
  const casilla = ([nombre, i]) => (
    <label key={i} className="mh-dropdown-item">
      <input type="checkbox" checked={seleccion.has(i)} onChange={() => toggle(i)} />
      <span>{nombre}</span>
    </label>
  );
  const resto = coinciden.length - TOPE_OPERADORES;
  return (
    <div className="mh-dropdown go-op-caja" ref={ref}>
      <button type="button" id={id} className={`empresa-select mh-dropdown-boton ${abierto ? 'abierto' : ''}${seleccion.size ? ' go-op-con' : ''}`}
        onClick={() => { if (!abierto) setTexto(''); setAbierto((v) => !v); }} aria-expanded={abierto} title={seleccion.size ? tildados.map(([n]) => n).join(' + ') : undefined}>
        <span>{resumen}</span><span className="mh-dropdown-caret">▾</span>
      </button>
      {seleccion.size > 0 && (
        <button type="button" className="go-op-limpiar" aria-label={textos.quitar} title={textos.quitar} onClick={() => onCambiar(new Set())}>×</button>
      )}
      {abierto && (
        <div className="mh-dropdown-panel go-op-panel">
          <input
            className="empresa-select go-op-buscar" type="search" value={texto} autoFocus autoComplete="off"
            placeholder={textos.buscar(opciones.length)} aria-label={textos.rotulo}
            onChange={(e) => setTexto(e.target.value)}
          />
          <div className="go-tipos-acciones">
            <span>{seleccion.size ? `${fmt.int(seleccion.size)} ${seleccion.size === 1 ? 'tildado' : 'tildados'}` : 'Todos · tildá uno o más'}</span>
            {seleccion.size > 0 && <button type="button" onClick={() => onCambiar(new Set())}>Ninguno</button>}
          </div>
          <div className="go-op-lista">
            {tildados.map(casilla)}
            {tildados.length > 0 && coinciden.length > 0 && <div className="go-op-sep" />}
            {coinciden.slice(0, TOPE_OPERADORES).map(casilla)}
            {!coinciden.length && palabras.length > 0 && (
              <div className="go-op-nota">
                {tildados.some(([, , t]) => palabras.every((w) => t.includes(w))) ? textos.noMas : textos.ninguno}
              </div>
            )}
            {resto > 0 && <div className="go-op-nota">y {fmt.int(resto)} más: {textos.acotar}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Tarjeta KPI de precio (o de volumen, con `sufijo`) con la variación contra el mes anterior. */
export function Tarjeta({ label, valor, base, unidad, mesAnt, tono, sufijo }) {
  const d = variacion(valor, base);
  return (
    <div className={`kpi-card ${tono ? `tone-${tono}` : ''}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-val">{fmtPrecio(valor, unidad)}{sufijo && <> <span className="kpi-unidad">{sufijo}</span></>}</div>
      {d != null ? (
        <div className="kpi-sub">
          <span className={d >= 0 ? 'delta-pos' : 'delta-neg'}>{d >= 0 ? '▲' : '▼'}{fmt.pct(Math.abs(d))}</span>
          {' '}vs. {fmt.monthShort(mesAnt)}
        </div>
      ) : (
        <div className="kpi-sub">sin dato comparable</div>
      )}
    </div>
  );
}

/**
 * Tooltip de las series de precio: las variaciones (acumulada, mensual) en %,
 * el resto como precio en la unidad elegida; extraFmt permite un formato
 * propio por dataKey (por ejemplo toneladas) y rotulo uno propio para el
 * título (por ejemplo, avisar que el año en curso está incompleto).
 */
export function TooltipSerie({ active, payload, label, unidad, anual, extraFmt = {}, rotulo }) {
  if (!active || !payload?.length) return null;
  const esPct = (k) => k === 'acumulada' || k === 'mensual';
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{rotulo ? rotulo(label) : anual ? label : fmt.monthShort(label)}</div>
      {payload.filter((p) => p.value != null).map((p) => (
        <div key={p.dataKey} className="chart-tooltip-row">
          <div className="chart-tooltip-row-label">
            <span className="chart-tooltip-swatch" style={{ background: p.color || p.fill }} />
            <span>{p.name}</span>
          </div>
          <span className="chart-tooltip-row-val">
            {extraFmt[p.dataKey] ? extraFmt[p.dataKey](p.value)
              : esPct(p.dataKey) ? fmt.pct(p.value)
                : `${fmtPrecio(p.value, unidad)} ${unidad}`}
          </span>
        </div>
      ))}
    </div>
  );
}
