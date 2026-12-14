import { useEffect, useMemo, useRef, useState } from 'react';
import empresasData from '../../data/empresas.json';
import comprasData from '../../data/compras_cupo.json';
import petrolerasData from '../../data/petroleras.json';
import capacidadData from '../../data/capacidad.json';
import { PRESIDENCIAS } from '../../lib/gestiones.js';
import { fmt } from '../../lib/format.js';
import { useTheme } from '../../lib/theme.jsx';
import { COLORES_HOLDING, COLORES_PETROLERA } from './coloresComprasCupo.js';
import { COLORES_RANKING } from '../gasoil/coloresRanking.js';
import DropdownMulti from './DropdownMulti.jsx';
import './Mercado.css';
import '../charts/Chart.css';
import './RankingVolumenes.css';

/**
 * Ranking de volúmenes (pedido de HDO del 14/12/2026): la misma idea que el
 * Ranking de precios de Gas oil, pero con cantidades. Se elige qué volumen
 * (producción, cupo, ventas al cupo, extracupo, exportaciones, compras al cupo
 * de las petroleras, ventas de gas oil), cómo se agrupa, el mes base y el mes
 * hasta donde llega. Dos carreras de barras una al lado de la otra: el volumen
 * del mes y el acumulado desde el mes base. Con Play los meses avanzan y las
 * barras se deslizan cuando uno pasa a otro; está pensada para grabarla en
 * video, así que la escena (título, período y las dos carreras) va sola en un
 * recuadro, sin tabla ni otros gráficos.
 */

const MESES = comprasData.meses; // 2008-01 … último mes del detalle
const ULTIMO = MESES.at(-1);
const IDX = new Map(MESES.map((f, i) => [f, i]));
const BASE_DEFAULT = IDX.has('2024-01') ? '2024-01' : MESES[0];

const CATEGORIA = { INTEGRADA: 'Integradas', 'NO INTEGRADA': 'No integradas', COMERCIALIZADORA: 'Comercializadoras' };
const COLOR_CATEGORIA = {
  light: { Integradas: '#cd7a12', 'No integradas': '#1f6fd1', Comercializadoras: '#7a8290' },
  dark: { Integradas: '#d08a2a', 'No integradas': '#4d8ef0', Comercializadoras: '#8b94a1' },
};

// Filtro de categoría (pedido de HDO del 14/12/2026): qué categorías de elaboradoras entran, con casillas
const CATEGORIAS = Object.keys(CATEGORIA);

// Columnas de la serie de cada empresa en empresas.json: [fecha, prod, cupo, vc, xq, exp, cotab]
const COL = { prod: 1, cupo: 2, vc: 3, xq: 4, exp: 5 };
const AGRUPAR_ELAB = [
  ['grupo', 'Grupo económico'],
  ['empresa', 'Empresa elaboradora'],
  ['categoria', 'Categoría'],
];
const MEDIDAS = [
  { id: 'vc', nombre: 'Ventas al cupo', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  { id: 'xq', nombre: 'Ventas extracupo', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  { id: 'exp', nombre: 'Exportaciones', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  { id: 'ventas', nombre: 'Ventas totales (cupo + extracupo + exportación)', corto: 'Ventas totales', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  { id: 'prod', nombre: 'Producción', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  { id: 'cupo', nombre: 'Cupo asignado', de: ' de biodiésel', unidad: 't', agrupar: AGRUPAR_ELAB },
  // Cumplimiento: ventas al cupo sobre cupo asignado; el acumulado es suma de ventas sobre suma de cupo
  // No entregado: cupo asignado menos ventas al cupo, en toneladas. Color por la
  // parte del cupo que quedó sin entregar (semáforo, pedido de HDO del 14/12/2026)
  { id: 'noent', nombre: 'Volumen no entregado (cupo asignado - ventas al cupo)', corto: 'Volumen no entregado', de: '', unidad: 't', diferencia: ['cupo', 'vc'], semaforo: 'noent', agrupar: AGRUPAR_ELAB },
  // Factores de utilización (HDO, 14/12/2026): sobre la capacidad instalada, con
  // las ventas al cupo, con la producción o con el cupo asignado ("asignado")
  { id: 'util', nombre: 'Factor de utilización (ventas al cupo / capacidad instalada)', corto: 'Factor de utilización', de: '', unidad: '%', cociente: ['util:vc', 'capmes'], semaforo: 'util', agrupar: AGRUPAR_ELAB },
  { id: 'utilprod', nombre: 'Factor de utilización de producción (producción / capacidad instalada)', corto: 'Factor de utilización de producción', de: '', unidad: '%', cociente: ['util:prod', 'capmes'], semaforo: 'util', agrupar: AGRUPAR_ELAB },
  { id: 'utilasig', nombre: 'Factor de utilización asignado (cupo asignado / capacidad instalada)', corto: 'Factor de utilización asignado', de: '', unidad: '%', cociente: ['util:cupo', 'capmes'], semaforo: 'util', agrupar: AGRUPAR_ELAB },
  { id: 'cumpl', nombre: 'Cumplimiento del cupo (ventas al cupo / cupo asignado)', corto: 'Cumplimiento del cupo', de: '', unidad: '%', cociente: ['vc', 'cupo'], semaforo: 'cumpl', agrupar: AGRUPAR_ELAB },
  { id: 'compras', nombre: 'Compras al cupo', de: ' de biodiésel', unidad: 't', agrupar: [['petrolera', 'Petrolera']] },
  { id: 'gasoil', nombre: 'Ventas de gas oil', de: '', unidad: 'm³', agrupar: [['petrolera', 'Petrolera']] },
];

// Presidencias como en el Ranking de precios: base = diciembre del año en que
// asume, hasta = noviembre del año en que termina (o el último mes)
const PERIODOS = PRESIDENCIAS.map((p) => {
  const desde = `${p.desde.slice(0, 4)}-12`;
  const hasta = p.hasta ? `${p.hasta.slice(0, 4)}-11` : ULTIMO;
  return { id: p.presidente, nombre: p.corto, desde: desde < MESES[0] ? MESES[0] : desde, hasta: hasta > ULTIMO ? ULTIMO : hasta };
}).filter((p) => p.hasta > MESES[0] && p.desde < ULTIMO);

// Capacidad instalada por empresa y año (capacidad.json, solo condición ON, en
// t/año), como la pestaña Capacidad. Para un año sin dato se usa el último
// informado anterior (la serie llega hasta enero del último año).
const CAP = new Map();
for (const r of capacidadData.serie) {
  if (r.condicion !== 'ON') continue;
  if (!CAP.has(r.empresa)) CAP.set(r.empresa, new Map());
  CAP.get(r.empresa).set(Number(r.fecha.slice(0, 4)), r.capacidad);
}
const ULTIMO_ANIO_CAP = Math.max(...capacidadData.serie.map((r) => Number(r.fecha.slice(0, 4))));
/** Capacidad mensual (t) de una empresa en un mes: la anual / 12; 0 si ese año no estaba en condición ON. */
function capacidadMes(empresa, fecha) {
  const anios = CAP.get(empresa);
  if (!anios) return 0;
  const a = Math.min(Number(fecha.slice(0, 4)), ULTIMO_ANIO_CAP);
  return (anios.get(a) || 0) / 12;
}

/** Series por entidad: nombre → Float64Array con un valor por mes de MESES. */
function armarSerie(medida, agrupar, cats) {
  const out = new Map();
  const sumar = (nombre, i, v) => {
    if (!nombre || i == null || !v) return;
    let a = out.get(nombre);
    if (!a) { a = new Float64Array(MESES.length); out.set(nombre, a); }
    a[i] += v;
  };
  if (medida === 'compras') {
    for (const [m, , p, t] of comprasData.ventas) sumar(comprasData.petroleras[p], IDX.get(comprasData.meses[m]), t);
  } else if (medida === 'gasoil') {
    for (const fila of petrolerasData.go_empresas_mensual) {
      const i = IDX.get(fila.fecha);
      for (const [k, v] of Object.entries(fila)) if (k !== 'fecha') sumar(k, i, v);
    }
  } else {
    for (const e of empresasData.empresas) {
      if (cats && !cats.includes(e.categoria)) continue;
      const nombre = agrupar === 'empresa' ? e.empresa
        : agrupar === 'categoria' ? (CATEGORIA[e.categoria] || e.categoria)
          : (e.grupo || e.empresa);
      if (medida === 'capmes') {
        // Capacidad instalada del año (plantas en condición ON), repartida en doce meses
        for (let i = 0; i < MESES.length; i++) sumar(nombre, i, capacidadMes(e.empresa, MESES[i]));
        continue;
      }
      for (const r of e.serie) {
        // En los factores de utilización el numerador cuenta solo en los meses con capacidad informada
        if (medida.startsWith('util:')) {
          if (capacidadMes(e.empresa, r[0]) > 0) sumar(nombre, IDX.get(r[0]), r[COL[medida.slice(5)]]);
          continue;
        }
        const v = medida === 'ventas' ? (r[COL.vc] || 0) + (r[COL.xq] || 0) + (r[COL.exp] || 0) : r[COL[medida]];
        sumar(nombre, IDX.get(r[0]), v);
      }
    }
  }
  return out;
}

/** Serie principal y, en los cocientes (cumplimiento) y diferencias (no entregado), la segunda; con sus sumas acumuladas. */
function armarVariable(m, agrupar, cats) {
  const par = m.cociente || m.diferencia;
  const num = armarSerie(par ? par[0] : m.id, agrupar, cats);
  const den = par ? armarSerie(par[1], agrupar, cats) : null;
  const acumular = (series) => {
    const out = new Map();
    for (const [n, a] of series) {
      const p = new Float64Array(a.length);
      let s = 0;
      for (let i = 0; i < a.length; i++) { s += a[i]; p[i] = s; }
      out.set(n, p);
    }
    return out;
  };
  return {
    num, den, pnum: acumular(num), pden: den ? acumular(den) : null,
    modo: m.cociente ? 'cociente' : m.diferencia ? 'diferencia' : null,
    ultimo: ultimoActivo(m, agrupar, cats, num),
  };
}

/**
 * Último mes en que opera cada uno (índice de MESES). Elaboradoras: el último
 * mes con producción, cupo, ventas al cupo, extracupo o exportación (un grupo
 * opera mientras opere alguna de sus empresas). Petroleras: el último mes con
 * dato en la serie de la variable.
 */
function ultimoActivo(m, agrupar, cats, num) {
  const out = new Map();
  if (m.agrupar === AGRUPAR_ELAB) {
    for (const e of empresasData.empresas) {
      if (cats && !cats.includes(e.categoria)) continue;
      const nombre = agrupar === 'empresa' ? e.empresa
        : agrupar === 'categoria' ? (CATEGORIA[e.categoria] || e.categoria)
          : (e.grupo || e.empresa);
      for (const r of e.serie) {
        if ([COL.prod, COL.cupo, COL.vc, COL.xq, COL.exp].some((c) => r[c] > 0)) {
          const i = IDX.get(r[0]);
          if (i != null && i > (out.get(nombre) ?? -1)) out.set(nombre, i);
        }
      }
    }
  } else {
    for (const [n, a] of num) {
      for (let i = a.length - 1; i >= 0; i--) if (a[i] > 0) { out.set(n, i); break; }
    }
  }
  return out;
}

/** Los que ya no operan en el mes i (su último mes de actividad quedó atrás). */
const yaNoOperan = (V, i) => new Set([...V.ultimo].filter(([, u]) => u < i).map(([n]) => n));

/** Filas de una carrera: en el mes (i0 = i1) o acumulado de i0 a i1. */
function filasDe(V, i0, i1) {
  const suma = (p, n) => { const a = p.get(n); return a ? a[i1] - (i0 > 0 ? a[i0 - 1] : 0) : 0; };
  const nombres = new Set([...V.num.keys(), ...(V.den ? V.den.keys() : [])]);
  let tn = 0;
  let td = 0;
  const filas = [...nombres].map((n) => {
    const x = suma(V.pnum, n);
    tn += x;
    if (!V.modo) return { n, v: x };
    const d = suma(V.pden, n);
    td += d;
    if (V.modo === 'diferencia') {
      // x = cupo, d = vendido al cupo
      return { n, v: x - d };
    }
    return { n, v: d > 0 ? (x / d) * 100 : 0 };
  });
  // En el no entregado, el total es la suma de lo que se muestra (los que entregaron de menos)
  const total = V.modo === 'cociente' ? (td > 0 ? (tn / td) * 100 : null)
    : V.modo === 'diferencia' ? filas.reduce((s2, f) => s2 + (f.v > 0 ? f.v : 0), 0) : tn;
  return { filas, total };
}

const UNIVERSO = {
  empresa: empresasData.empresas.map((e) => e.empresa),
  grupo: empresasData.empresas.map((e) => e.grupo || e.empresa),
  categoria: Object.values(CATEGORIA),
  petrolera: [...comprasData.petroleras, ...petrolerasData.go_empresas_mensual.flatMap((f) => Object.keys(f).filter((k) => k !== 'fecha'))],
};

/** Un color fijo por nombre: el del sitio si lo tiene; si no, uno de la paleta del ranking que no esté usado. */
function armarColores(agrupar, tema) {
  const nombres = [...new Set(UNIVERSO[agrupar])];
  const fijos = agrupar === 'categoria' ? COLOR_CATEGORIA[tema]
    : agrupar === 'petrolera' ? COLORES_PETROLERA[tema] : COLORES_HOLDING[tema];
  const usados = new Set(nombres.map((n) => fijos[n]).filter(Boolean));
  const pozo = Object.values((COLORES_RANKING[tema] || COLORES_RANKING.light)).filter((c) => !usados.has(c));
  const out = new Map();
  let k = 0;
  for (const n of [...nombres].sort((a, b) => a.localeCompare(b, 'es'))) {
    out.set(n, fijos[n] || pozo[k++ % pozo.length]);
  }
  return out;
}

// Nombres públicos de los grupos (regla de HDO del 19/09/2026); el dato se sigue buscando por el del maestro
const NOMBRE_PUBLICO = { 'GRUPO BOJANICH': 'GRUPO BAHÍA ENERGÍA', 'GRUPO PUCCIARIELLO': 'GRUPO ROSARIO BIO', 'GRUPO BOLZÁN': 'GRUPO BOLZAN' };
// Destacar (HDO, 14/12/2026): hasta tres, cada una con su color; el resto, gris
const MAX_DESTACADAS = 3;
const COLORES_DESTACADAS = ['#1f6feb', '#f28c28', '#8e44ad'];
// El resto, en grises distintos (uno fijo por nombre), para que se sigan distinguiendo entre sí
const GRISES = {
  light: ['#b4b8be', '#cfd2d6', '#a3a8af', '#dcdee1', '#bfc3c8', '#94999f', '#c8cbcf', '#aeb2b8'],
  dark: ['#4b5159', '#5e646c', '#3f444b', '#6b7179', '#555b63', '#787e86', '#474c53', '#626870'],
};
const rotuloNombre = (n) => NOMBRE_PUBLICO[n] || n.replace(/\s+S\.?A\.?(\.?P\.?A\.?)?$/i, '');

export default function RankingVolumenes() {
  const { theme } = useTheme();
  const [medidaId, setMedidaId] = useState('vc');
  const [medida2Id, setMedida2Id] = useState(''); // segunda variable, solo acumulado ('' = ninguna)
  const [agrupar, setAgrupar] = useState('grupo');
  const [catsSel, setCatsSel] = useState(() => new Set(CATEGORIAS));
  const [base, setBase] = useState(BASE_DEFAULT);
  const [hasta, setHasta] = useState(ULTIMO);
  const [mes, setMes] = useState(ULTIMO);
  const [cantidad, setCantidad] = useState(10);
  // Las que dejaron de operar: se siguen mostrando en el acumulado o no (el total no cambia)
  const [ocultarCerradas, setOcultarCerradas] = useState(false);
  // Columna 1: 'mes' (variable 1 en el mes), 'otra' (otra variable, en acumulado) o 'nada'
  const [col1, setCol1] = useState('mes');
  const [medida3Id, setMedida3Id] = useState('cupo'); // la variable de la columna 1 cuando es 'otra'
  const [paso, setPaso] = useState(900); // milisegundos por mes
  const [jugando, setJugando] = useState(false);
  const timer = useRef(null);
  const raiz = useRef(null);

  const medida = MEDIDAS.find((m) => m.id === medidaId);
  const agruparDe = (m) => (m.agrupar.some(([id]) => id === agrupar) ? agrupar : m.agrupar[0][0]);
  const agruparValido = agruparDe(medida);
  // null = todas (sin filtro); si no, la lista de categorías tildadas
  const filtro = useMemo(() => {
    const cats = CATEGORIAS.filter((c) => catsSel.has(c));
    if (cats.length === CATEGORIAS.length) return { cats: null, rotulo: '' };
    const nombres = cats.map((c) => CATEGORIA[c].toLowerCase());
    const rotulo = nombres.length ? `solo ${nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]}` : 'ninguna categoría';
    return { cats, rotulo };
  }, [catsSel]);
  const resumenCats = filtro.cats == null ? 'Todas' : filtro.cats.length ? filtro.cats.map((c) => CATEGORIA[c]).join(', ') : 'Ninguna';
  const V1 = useMemo(() => armarVariable(medida, agruparValido, filtro.cats), [medida, agruparValido, filtro]);
  const medida2 = MEDIDAS.find((m) => m.id === medida2Id) || null;
  const agrupar2 = medida2 ? agruparDe(medida2) : null;
  const V2 = useMemo(() => (medida2 ? armarVariable(medida2, agrupar2, filtro.cats) : null), [medida2, agrupar2, filtro]);
  const colores = useMemo(() => armarColores(agruparValido, theme), [agruparValido, theme]);
  // Destacadas: se eligen entre los de la agrupación de la variable principal y se vacían si cambia
  const [destacadas, setDestacadas] = useState([]);
  useEffect(() => { setDestacadas([]); }, [agruparValido]);
  const opcionesDestacar = useMemo(
    () => [...new Set(UNIVERSO[agruparValido])].sort((a, b) => rotuloNombre(a).localeCompare(rotuloNombre(b), 'es')),
    [agruparValido],
  );
  const cambiarDestacadas = (set) => {
    // Conserva el orden en que se tildaron (define el color) y no deja pasar de tres
    const nuevas = [...destacadas.filter((n) => set.has(n)), ...[...set].filter((n) => !destacadas.includes(n))];
    if (nuevas.length <= MAX_DESTACADAS) setDestacadas(nuevas);
  };
  const destacado = destacadas.length
    ? { colores: new Map(destacadas.map((n, i) => [n, COLORES_DESTACADAS[i]])), gris: (() => {
        // Un gris por nombre, en el orden alfabético de la agrupación: no cambia al moverse la carrera
        const tonos = GRISES[theme] || GRISES.light;
        const m = new Map();
        opcionesDestacar.forEach((n, i) => m.set(n, tonos[i % tonos.length]));
        return (n) => m.get(n) || tonos[0];
      })() }
    : null;
  const resumenDestacar = destacadas.length ? destacadas.map(rotuloNombre).join(', ') : 'Ninguna';
  const colores2 = useMemo(() => (agrupar2 ? armarColores(agrupar2, theme) : null), [agrupar2, theme]);
  const medida3 = col1 === 'otra' ? MEDIDAS.find((m) => m.id === medida3Id) : null;
  const agrupar3 = medida3 ? agruparDe(medida3) : null;
  const V3 = useMemo(() => (medida3 ? armarVariable(medida3, agrupar3, filtro.cats) : null), [medida3, agrupar3, filtro]);
  const colores3 = useMemo(() => (agrupar3 ? armarColores(agrupar3, theme) : null), [agrupar3, theme]);

  const iBase = IDX.get(base);
  const iHasta = IDX.get(hasta);
  const iMes = Math.min(Math.max(IDX.get(mes), iBase), iHasta);
  const mesVisto = MESES[iMes];

  const delMes = filasDe(V1, iMes, iMes);
  const acumulado = filasDe(V1, iBase, iMes);
  const acumulado2 = V2 ? filasDe(V2, iBase, iMes) : null;
  const ocultos1 = ocultarCerradas ? yaNoOperan(V1, iMes) : null;
  const ocultos2 = ocultarCerradas && V2 ? yaNoOperan(V2, iMes) : null;
  const acumulado3 = V3 ? filasDe(V3, iBase, iMes) : null;
  const ocultos3 = ocultarCerradas && V3 ? yaNoOperan(V3, iMes) : null;

  // El scroll frena con la barra de tiempo arriba (HDO, 14/12/2026). Solo al
  // bajar: si se usara el imán de CSS, en una pantalla alta la página vuelve
  // sola a la línea y no se puede subir a los filtros.
  useEffect(() => {
    const el = raiz.current;
    const html = document.documentElement;
    const destino = () => {
      const freno = el?.querySelector('.rv-freno');
      if (!freno) return null;
      const pad = parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
      return Math.round(freno.getBoundingClientRect().top + window.scrollY - pad - 10);
    };
    // Si la página es corta y no llega a bajar hasta esa línea, se suma el aire justo abajo
    const ajustar = () => {
      const d = destino();
      if (d == null) return;
      const actual = parseFloat(el.style.paddingBottom) || 0;
      const alcance = html.scrollHeight - actual - window.innerHeight;
      const falta = Math.max(0, Math.ceil(d - alcance));
      if (Math.abs(falta - actual) > 1) el.style.paddingBottom = `${falta}px`;
    };
    // Frena solo a quien baja desde arriba de la línea; desde la línea se sigue bajando libre
    let previo = window.scrollY;
    let inicio = null;
    let espera;
    const alScroll = () => {
      const y = window.scrollY;
      if (inicio == null) inicio = previo;
      previo = y;
      clearTimeout(espera);
      espera = setTimeout(() => {
        const d = destino();
        const yy = window.scrollY;
        if (d != null && inicio < d - 2 && yy > inicio && yy !== d && Math.abs(yy - d) < 220) {
          window.scrollTo({ top: d, behavior: 'smooth' });
        }
        inicio = null;
      }, 140);
    };
    ajustar();
    const ro = new ResizeObserver(ajustar);
    ro.observe(el);
    window.addEventListener('resize', ajustar);
    window.addEventListener('scroll', alScroll, { passive: true });
    return () => {
      clearTimeout(espera);
      ro.disconnect();
      window.removeEventListener('resize', ajustar);
      window.removeEventListener('scroll', alScroll);
    };
  }, []);

  // Play: avanza un mes por paso desde la base hasta el mes final
  useEffect(() => {
    if (!jugando) return undefined;
    timer.current = setInterval(() => {
      setMes((m) => {
        const i = IDX.get(m);
        if (i >= iHasta) { setJugando(false); return m; }
        return MESES[i + 1];
      });
    }, paso);
    return () => clearInterval(timer.current);
  }, [jugando, paso, iHasta]);
  const play = () => {
    if (!jugando && iMes >= iHasta) setMes(base);
    setJugando((j) => !j);
  };
  const elegirBase = (f) => { setJugando(false); setBase(f); if (f >= hasta) setHasta(ULTIMO); setMes(f); }; // muestra el mes base hasta que se corra la carrera (HDO)
  const elegirHasta = (f) => { setJugando(false); setHasta(f); setMes(f); };
  const presidenciaActiva = PERIODOS.find((p) => p.desde === base && p.hasta === hasta)?.id || '';
  const elegirPresidencia = (id) => {
    const p = PERIODOS.find((q) => q.id === id);
    if (p) { setJugando(false); setBase(p.desde); setHasta(p.hasta); setMes(p.desde); }
  };

  const rotuloAgrupar = (m, ag) => m.agrupar.find(([id]) => id === ag)[1].toLowerCase();
  // El filtro de categoría solo toca a las variables de las elaboradoras
  const filtrada = (m) => filtro.cats && m.agrupar === AGRUPAR_ELAB;
  const conFiltro = (m) => (filtrada(m) ? ` (${filtro.rotulo})` : '');
  const tituloDe = (m, ag) => `${m.corto || m.nombre}${m.de}, por ${rotuloAgrupar(m, ag)}${conFiltro(m)}`;
  const UNIDAD_LARGA = { t: 'toneladas', 'm³': 'metros cúbicos', '%': 'porcentaje' };
  const opcionesMedida = (
    <>
      <optgroup label="Biodiésel, por elaboradora">
        {MEDIDAS.filter((m) => m.agrupar === AGRUPAR_ELAB).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </optgroup>
      <optgroup label="Petroleras">
        {MEDIDAS.filter((m) => m.agrupar !== AGRUPAR_ELAB).map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.de}</option>)}
      </optgroup>
    </>
  );
  const duracion = Math.round(paso * 0.92);
  const columnas = (col1 === 'nada' ? 1 : 2) + (medida2 ? 1 : 0); // carreras en la escena
  // Con más de una variable a la vista, cada carrera dice de qué variable es
  const varias = !!(medida2 || medida3);
  const nombreDe = (m) => m.corto || m.nombre;
  const acumDesde = `Acumulado · ${fmt.monthShort(base)} a ${fmt.monthShort(mesVisto)}`;
  // Título de la escena: la variable de la primera columna; el subtítulo nombra las otras, en el orden de las columnas
  const principal = medida3 || medida;
  const agrPrincipal = medida3 ? agrupar3 : agruparValido;
  const otras = (medida3 ? [medida, medida2] : [medida2]).filter(Boolean);
  const otrasAgr = (m) => (m === medida2 ? agrupar2 : m === medida ? agruparValido : agrupar3);

  return (
    <div className="rv" ref={raiz}>
      <div className="rv-filtros">
        {/* Qué va en cada columna, de izquierda a derecha (HDO, 14/12/2026) */}
        <div className="rv-filtro">
          <label htmlFor="rv-col1">Columna 1 muestra</label>
          <select id="rv-col1" className="empresa-select" value={col1} onChange={(e) => { setJugando(false); setCol1(e.target.value); }}>
            <option value="mes">El mes de la variable de la columna 2</option>
            <option value="otra">Otra variable, acumulada</option>
            <option value="nada">Nada (no se muestra)</option>
          </select>
        </div>
        {col1 === 'otra' && (
          <div className="rv-filtro rv-f-medida">
            <label htmlFor="rv-medida3">Columna 1 · variable (acumulado)</label>
            <select id="rv-medida3" className="empresa-select" value={medida3Id} onChange={(e) => { setJugando(false); setMedida3Id(e.target.value); }}>
              {opcionesMedida}
            </select>
          </div>
        )}
        <div className="rv-filtro rv-f-medida">
          <label htmlFor="rv-medida">{col1 === 'mes' ? 'Columnas 1 y 2 · variable (mes y acumulado)' : `Columna ${col1 === 'nada' ? 1 : 2} · variable (acumulado)`}</label>
          <select id="rv-medida" className="empresa-select" value={medidaId} onChange={(e) => { setJugando(false); setMedidaId(e.target.value); }}>
            {opcionesMedida}
          </select>
        </div>
        <div className="rv-filtro rv-f-medida">
          <label htmlFor="rv-medida2">{`Columna ${col1 === 'nada' ? 2 : 3} · variable (acumulado)`}</label>
          <select id="rv-medida2" className="empresa-select" value={medida2Id} onChange={(e) => { setJugando(false); setMedida2Id(e.target.value); }}>
            <option value="">Ninguna</option>
            {opcionesMedida}
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-agrupar">Agrupar por</label>
          <select id="rv-agrupar" className="empresa-select" value={agruparValido} onChange={(e) => setAgrupar(e.target.value)} disabled={medida.agrupar.length < 2 && !(medida2 && medida2.agrupar.length > 1)}>
            {(medida.agrupar.length > 1 || !medida2 ? medida : medida2).agrupar.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
          </select>
        </div>
        <div className="rv-filtro">
          <span className="rv-filtro-label">Categoría</span>
          <DropdownMulti
            opciones={CATEGORIAS} seleccion={catsSel} resumen={resumenCats} onCambiar={setCatsSel}
            rotulo={(c) => CATEGORIA[c]}
          />
        </div>
        <div className="rv-filtro">
          <span className="rv-filtro-label">Destacar (hasta {MAX_DESTACADAS})</span>
          <DropdownMulti
            opciones={opcionesDestacar} seleccion={new Set(destacadas)} resumen={resumenDestacar}
            onCambiar={cambiarDestacadas} rotulo={rotuloNombre} acciones={[['Ninguna', []]]}
          />
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-base">Mes base</label>
          <select id="rv-base" className="empresa-select" value={base} onChange={(e) => elegirBase(e.target.value)}>
            {[...MESES].reverse().filter((f) => f < ULTIMO).map((f) => <option key={f} value={f}>{fmt.monthShort(f)}</option>)}
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-hasta">Hasta</label>
          <select id="rv-hasta" className="empresa-select" value={hasta} onChange={(e) => elegirHasta(e.target.value)}>
            {[...MESES].reverse().filter((f) => f > base).map((f) => <option key={f} value={f}>{fmt.monthShort(f)}</option>)}
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-presidencia">Presidencia</label>
          <select id="rv-presidencia" className="empresa-select" value={presidenciaActiva} onChange={(e) => elegirPresidencia(e.target.value)}>
            <option value="">Elegir…</option>
            {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {fmt.monthShort(p.desde)} a {fmt.monthShort(p.hasta)}</option>)}
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-cantidad">Mostrar</label>
          <select id="rv-cantidad" className="empresa-select" value={cantidad} onChange={(e) => setCantidad(Number(e.target.value))}>
            {[5, 8, 10, 12, 15, 20, 25].map((n) => <option key={n} value={n}>{n} primeros</option>)}
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-cerradas" title="Las empresas que dejaron de operar, en el acumulado">Las que dejaron de operar</label>
          <select id="rv-cerradas" className="empresa-select" value={ocultarCerradas ? 'ocultar' : 'mostrar'} onChange={(e) => setOcultarCerradas(e.target.value === 'ocultar')}>
            <option value="mostrar">Siguen en el acumulado</option>
            <option value="ocultar">Salen del acumulado</option>
          </select>
        </div>
        <div className="rv-filtro">
          <label htmlFor="rv-paso">Velocidad</label>
          <select id="rv-paso" className="empresa-select" value={paso} onChange={(e) => setPaso(Number(e.target.value))}>
            <option value={1800}>Lenta (1,8 s por mes)</option>
            <option value={1200}>Pausada (1,2 s por mes)</option>
            <option value={900}>Normal (0,9 s por mes)</option>
            <option value={500}>Rápida (0,5 s por mes)</option>
            <option value={300}>Ultrarrápida (0,3 s por mes)</option>
          </select>
        </div>
      </div>
      <div className="rv-linea-tiempo rv-freno">
        <input
          type="range" min={iBase} max={iHasta} value={iMes} aria-label="Mes que se muestra"
          onChange={(e) => { setJugando(false); setMes(MESES[Number(e.target.value)]); }}
        />
      </div>

      {/* La escena: lo que se graba. Título, período y las carreras (dos, o tres con la segunda variable). */}
      <div className="rv-escena">
        <div className="rv-escena-cabecera">
          <div>
            <div className="rv-escena-titulo">{tituloDe(principal, agrPrincipal)}</div>
            <div className="rv-escena-sub">
              {otras.length
                ? <>Y {otras.map((m) => `${nombreDe(m).toLowerCase()}${m.de}, por ${rotuloAgrupar(m, otrasAgr(m))}${conFiltro(m)}`).join('; y ')}, en el acumulado · desde {fmt.monthShort(base)}</>
                : <>En {UNIDAD_LARGA[principal.unidad]} · acumulado desde {fmt.monthShort(base)}</>}
            </div>
          </div>
          <div className="rv-escena-mes">{fmt.monthShort(mesVisto)}</div>
        </div>
        <div className={`rv-carreras${{ 1: ' rv-una', 3: ' rv-tres' }[columnas] || ''}`}>
          {col1 === 'mes' && <Carrera
            titulo={`${varias ? `${nombreDe(medida)} · ` : ''}En el mes · ${fmt.monthShort(mesVisto)}`} {...delMes} cantidad={cantidad}
            unidad={medida.unidad} colores={colores} duracion={duracion} destacado={destacado} parcial={!!filtrada(medida)} semaforo={medida.semaforo}
          />}
          {medida3 && <Carrera
            titulo={`${nombreDe(medida3)} · ${acumDesde}`} {...acumulado3} cantidad={cantidad} ocultos={ocultos3}
            unidad={medida3.unidad} colores={colores3} duracion={duracion} destacado={destacado} parcial={!!filtrada(medida3)} semaforo={medida3.semaforo}
          />}
          <Carrera
            titulo={`${varias ? `${nombreDe(medida)} · ` : ''}${acumDesde}`} {...acumulado} cantidad={cantidad} ocultos={ocultos1}
            unidad={medida.unidad} colores={colores} duracion={duracion} destacado={destacado} parcial={!!filtrada(medida)} semaforo={medida.semaforo}
          />
          {medida2 && (
            <Carrera
              titulo={`${nombreDe(medida2)} · ${acumDesde}`} {...acumulado2} cantidad={cantidad} ocultos={ocultos2}
              unidad={medida2.unidad} colores={colores2} duracion={duracion} destacado={destacado} parcial={!!filtrada(medida2)} semaforo={medida2.semaforo}
            />
          )}
        </div>
        {[...new Set([medida3, medida, medida2].map((m) => m?.semaforo).filter(Boolean))].map((tipo) => (
          <div key={tipo} className="rv-semaforo-leyenda">
            <span>{LEYENDA_SEMAFORO[tipo].antes}</span>
            {TRAMOS[tipo].map((b) => (
              <span key={b.id} className="rv-semaforo-item">
                <span className="rv-semaforo-muestra" style={{ background: `linear-gradient(90deg, ${b.intenso}, ${b.suave})` }} />
                {b.rotulo}
              </span>
            ))}
            <span>{LEYENDA_SEMAFORO[tipo].despues}</span>
          </div>
        ))}
        {ocultarCerradas && (
          <div className="rv-escena-nota">En el acumulado no se muestran las que dejaron de operar; el total las incluye.</div>
        )}
        <div className="rv-escena-pie">Fuente: Secretaría de Energía; procesamiento Explora · explorarg.com</div>
      </div>

      {/* Reproducir va abajo de la escena, fuera del cuadro que se graba (HDO, 14/12/2026) */}
      <div className="rv-abajo">
        <button type="button" className={`empresa-select rv-play${jugando ? ' activo' : ''}`} onClick={play}>
          {jugando ? '❚❚ Pausa' : '▶ Reproducir'}
        </button>
      </div>
    </div>
  );
}

// Alto de cada fila: con muchas, más apretadas para que la escena siga entrando en la pantalla
const altoFila = (cantidad) => (cantidad <= 15 ? 34 : cantidad <= 20 ? 28 : 24);

// Semáforos (HDO, 14/12/2026). Cada tramo con su degradé, del tono intenso al suave.
//  - No entregado: cada uno según su lugar en el no entregado total (lo no
//    entregado de cada uno / el no entregado total), acumulado de mayor a menor.
//    Rojo: los que juntan el primer 80% (también el que cruza el 80%);
//    amarillo: del 80% al 94%; verde: el último 6%. El primero del tramo, el
//    más intenso.
//  - Cumplimiento del cupo: según el propio cumplimiento. Rojo: menos de 85%
//    (más intenso cuanto más bajo); amarillo: de 85% a 89,99% (más intenso
//    cerca de 85%); verde: 90% o más (más intenso cuanto más alto, hasta 100%).
const ROJO = { intenso: '#ff0600', suave: '#ff5a4f' };
const AMARILLO = { intenso: '#cf9a06', suave: '#f6dd6a' };
const VERDE = { intenso: '#1f8a3e', suave: '#9fd88a' };
const TRAMOS = {
  noent: [
    { id: 'rojo', ...ROJO, rotulo: 'rojo, los que suman el primer 80%' },
    { id: 'amarillo', ...AMARILLO, rotulo: 'amarillo, del 80% al 94%' },
    { id: 'verde', ...VERDE, rotulo: 'verde, el último 6%' },
  ],
  cumpl: [
    { id: 'rojo', ...ROJO, rotulo: 'rojo, menos de 85%' },
    { id: 'amarillo', ...AMARILLO, rotulo: 'amarillo, de 85% a 89,99%' },
    { id: 'verde', ...VERDE, rotulo: 'verde, 90% o más' },
  ],
};
TRAMOS.util = [
  { id: 'rojo', ...ROJO, rotulo: 'rojo, menos de 60%' },
  { id: 'amarillo', ...AMARILLO, rotulo: 'amarillo, de 60% a 64,99%' },
  { id: 'verde', ...VERDE, rotulo: 'verde, 65% o más' },
];
const LEYENDA_SEMAFORO = {
  util: {
    antes: 'Color del factor de utilización:',
    despues: '(rojo y amarillo, más intensos cuanto más bajo; verde, más intenso cuanto más cerca de 100%)',
  },
  noent: {
    antes: 'Color del no entregado, según su parte en el no entregado total, acumulada de mayor a menor:',
    despues: '(dentro de cada color, más intenso el que más no entregó)',
  },
  cumpl: {
    antes: 'Color del cumplimiento del cupo:',
    despues: '(rojo y amarillo, más intensos cuanto más bajo; verde, más intenso cuanto más cerca de 100%)',
  },
};
const mezclar = (a, b, t) => {
  const ha = a.match(/\w\w/g).map((h) => parseInt(h, 16));
  const hb = b.match(/\w\w/g).map((h) => parseInt(h, 16));
  return `rgb(${ha.map((x, i) => Math.round(x + (hb[i] - x) * Math.min(1, Math.max(0, t)))).join(', ')})`;
};
/** No entregado: color según el % del total que acumulan los que están antes (mayores). */
function colorNoEntregado(antes) {
  const p = Math.min(100, Math.max(0, antes));
  if (p < 80) return mezclar(ROJO.intenso, ROJO.suave, p / 80);
  if (p < 94) return mezclar(AMARILLO.intenso, AMARILLO.suave, (p - 80) / 14);
  return mezclar(VERDE.intenso, VERDE.suave, (p - 94) / 6);
}
/** Factores de utilización (HDO, 14/12/2026): rojo debajo de 60% (30% o menos, el
 *  más intenso), amarillo de 60% a 64,99% (más intenso cerca de 60%), verde de
 *  65% a 100% (más intenso cuanto más cerca de 100%). */
function colorUtilizacion(v) {
  if (v < 60) return mezclar(ROJO.intenso, ROJO.suave, (v - 30) / 30);
  if (v < 65) return mezclar(AMARILLO.intenso, AMARILLO.suave, (v - 60) / 5);
  return mezclar(VERDE.suave, VERDE.intenso, (v - 65) / 35);
}
/** Cumplimiento del cupo: color según el cumplimiento (%). */
function colorCumplimiento(v) {
  if (v < 85) return mezclar(ROJO.intenso, ROJO.suave, (v - 50) / 35); // 50% o menos, el más intenso
  if (v < 90) return mezclar(AMARILLO.intenso, AMARILLO.suave, (v - 85) / 5);
  return mezclar(VERDE.suave, VERDE.intenso, (v - 90) / 10);
}

/** Carrera de barras: cada entidad tiene su fila, que se desliza a su puesto; las que quedan fuera se apagan. */
function Carrera({ titulo, filas, total, cantidad, unidad, colores, duracion, parcial, semaforo: semaforoPedido, ocultos, destacado }) {
  // Destacadas (HDO, 14/12/2026): a las elegidas las encierra un rectángulo de
  // su color. Sin semáforo, además su barra va en ese color y el resto en
  // grises; con semáforo, todas conservan el color del semáforo.
  const semaforo = semaforoPedido;
  const ALTO_FILA = altoFila(cantidad);
  const cifra = (f) => (unidad === '%' ? fmt.pct(f.v, 1) : fmt.int(f.v));
  const todosConValor = filas.filter((f) => f.v > 0).sort((a, b) => b.v - a.v || a.n.localeCompare(b.n, 'es'));
  // Semáforo: lo que acumulan, sobre el total de la carrera, los que están antes de cada uno.
  // Se calcula con todos, también los que ya no se muestran (no cambian el total).
  const antes = new Map();
  if (semaforo === 'noent') {
    const suma = todosConValor.reduce((s2, f) => s2 + f.v, 0) || 1;
    let acum = 0;
    for (const f of todosConValor) { antes.set(f.n, (acum / suma) * 100); acum += f.v; }
  }
  // Los que dejaron de operar salen de la carrera (si así se eligió); los demás suben de puesto
  const orden = ocultos ? todosConValor.filter((f) => !ocultos.has(f.n)) : todosConValor;
  const puesto = new Map(orden.map((f, i) => [f.n, i]));
  const max = orden[0]?.v || 1;
  const visibles = Math.min(cantidad, Math.max(orden.length, 1));
  // Todas las entidades siempre en el DOM (orden fijo por nombre) para que la transición las mueva
  const todas = [...filas].sort((a, b) => a.n.localeCompare(b.n, 'es'));
  const trans = `transform ${duracion}ms ease-in-out, opacity ${Math.round(duracion * 0.6)}ms ease`;
  return (
    <div className="rv-carrera">
      <div className="rv-carrera-titulo">
        <span>{titulo}</span>
        <span className="rv-carrera-total">{unidad === '%' ? `${parcial ? 'Conjunto' : 'Mercado'} ${total == null ? 's/d' : fmt.pct(total, 1)}` : `Total ${fmt.int(total)} ${unidad}`}</span>
      </div>
      <div className={`rv-pista${ALTO_FILA < 34 ? ' rv-pista-apretada' : ''}`} style={{ height: visibles * ALTO_FILA, '--rv-alto-barra': `${ALTO_FILA - 10}px` }}>
        {orden.length === 0 && <div className="rv-vacio">Sin datos en este mes</div>}
        {/* Los números de puesto quedan fijos; lo que se desliza son las filas. Así no
            se ven números cruzados mientras las barras cambian de lugar. */}
        {orden.slice(0, cantidad).map((_, i) => (
          <span key={`p${i}`} className="rv-puesto rv-puesto-fijo" style={{ top: i * ALTO_FILA, height: ALTO_FILA }}>{i + 1}</span>
        ))}
        {todas.map((f) => {
          const p = puesto.get(f.n);
          const adentro = p != null && p < cantidad;
          const y = (adentro ? p : visibles) * ALTO_FILA;
          const ancho = f.v > 0 ? Math.max(0.4, (f.v / max) * 100) : 0;
          return (
            <div
              key={f.n} className={`rv-fila${destacado?.colores.has(f.n) ? ' rv-fila-marco' : ''}`}
              style={{
                transform: `translateY(${y}px)`, opacity: adentro ? 1 : 0, transition: trans, height: ALTO_FILA,
                ...(destacado?.colores.has(f.n) ? { '--rv-marco': destacado.colores.get(f.n) } : {}),
              }}
            >
              <span className="rv-puesto" />
              <span className={`rv-nombre${destacado?.colores.has(f.n) ? ' rv-nombre-destacado' : ''}`} title={f.n}>{rotuloNombre(f.n)}</span>
              <span className="rv-barra-caja">
                <span
                  className="rv-barra"
                  style={{ width: `${ancho}%`, backgroundColor: !semaforo && destacado?.colores.has(f.n) ? destacado.colores.get(f.n)
                    : semaforo === 'noent' ? colorNoEntregado(antes.get(f.n) ?? 100)
                    : semaforo === 'cumpl' ? colorCumplimiento(f.v)
                      : semaforo === 'util' ? colorUtilizacion(f.v)
                        : destacado ? (destacado.colores.get(f.n) || destacado.gris(f.n)) : colores.get(f.n), transition: `width ${duracion}ms linear, background-color ${duracion}ms linear` }}
                />
                <span className="rv-valor" style={{ left: `${ancho}%`, transition: `left ${duracion}ms linear` }}>
                  {cifra(f)}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
