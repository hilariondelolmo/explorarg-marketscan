// La consulta «El ejercicio» (HDO, 1/12/2026): cada destinatario entra con un enlace propio
// (/ejercicio/<clave>) y deja su respuesta, que puede cambiar cuando quiera.
//
// Reglas de funcionamiento (HDO, 1/12/2026):
//   a. se lleva la cuenta de cada vez que la persona entra y de lo que cambia en cada acceso;
//   b. si entró y a los N minutos no respondió, la página se cierra; el acceso vale igual y
//      queda registrado que decidió no responder (N = CONSULTA_MINUTOS, a definir);
//   c. la página muestra, al final, la fecha de cada acceso y los cambios que hizo.
// El resultado de cada acceso se deduce de las horas guardadas, no de lo que avise el navegador:
// así cuenta igual si la persona cerró la pestaña antes de que la página se cierre sola.
//
// Ni la lista de destinatarios ni las respuestas están en el repositorio, que es público.
//   - En esta Mac viven en ~/.cache/explorarg/consulta/ (o en CONSULTA_CARPETA):
//       destinatarios.json  { "<clave>": { "nombre": "...", "biocombustible": "biodiesel" | "bioetanol", "prueba": true? } }
//       respuestas.json     { "<clave>": { postura, motivos, tildadas, senadores, sector, razones, cambios, porcentajes, aceptaA, aceptaB, razon, texto, guardada } }
//       accesos.json        { "<clave>": [ { n, inicio, habia, cambios: [ { hora, detalle: [...], respuesta } ] } ] }
//       video.mp4           el video de introducción (publicado va por YouTube)
//   - Publicado (Vercel): en Firestore, colección "consulta", un documento por destinatario con la clave como nombre:
//       consulta/<clave>    { nombre, biocombustible, presentacion?, prueba?, respuesta?, accesos? }
//     Los destinatarios los sube scripts/consulta_subir.mjs (lo corre HDO, o Claude con su orden).
//
// La segunda consulta (HDO, 4/12/2026: «La ley obliga a un corte, pero prohíbe que se cumpla») va en la misma página
// personal, con su video y un cuestionario de opciones (src/lib/consulta2.js). Se guarda aparte de la primera:
//   - en esta Mac, respuestas2.json { "<clave>": { r, textos, texto, guardada } } y video2.mp4;
//   - publicado, el campo `respuesta2` del mismo documento.
// En cada acceso, lo que la persona cambia en la segunda queda en `cambios2` (y `habia2` dice si ya la tenía respondida).
// Regla de HDO: primero se revisa en el usuario de prueba. Mientras no se abra a todos (campo `segunda: "todos"` en la
// configuración: config.json en esta Mac, consulta_config/prueba publicado), la ven solo los destinatarios de prueba.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getFirestore } from 'firebase-admin/firestore';
import { app, hayLlave } from '../cuentas/firebase.js';
import { VOTACION } from '../../src/data/mapa-recinto.js';
import { PREGUNTAS2, faltan2, normalizar2 } from '../../src/lib/consulta2.js';

export const POSTURAS = ['sin_cambios', 'con_cambios'];
// Los cambios que se pueden pedir (los textos, que son de HDO, están en src/pages/Consulta.jsx).
// En los dos de licitación la persona elige además un porcentaje: de 50 a 100, de a 10.
export const CAMBIOS = ['limite_grupo', 'limite_todas', 'reserva', 'vencimiento', 'licitacion_ni', 'licitacion_libre', 'segunda_generacion', 'condicion', 'retroactividad', 'adecuacion'];
export const CON_PORCENTAJE = ['licitacion_ni', 'licitacion_libre'];
const PORCENTAJES = [50, 60, 70, 80, 90, 100];
// HDO, 1/12/2026: a quien elabora biodiésel (o representa sus intereses) y pide aprobar la ley tal como vino se le
// pregunta qué motiva el pedido, con lugar para que exponga sus razones en cada motivo.
export const MOTIVOS = ['posible', 'cae', 'otro'];
// Dentro de cada motivo hay razones ya escritas para tildar (HDO: facilitarlas, y dejar siempre el lugar para escribir).
// Los textos están en src/pages/Consulta.jsx.
export const RAZONES_HECHAS = {
  posible: ['acuerdo', 'votos', 'descartadas', 'sin_alternativas', 'tiempo'],
  cae: ['senado_rechaza', 'ejecutivo', 'sector', 'acuerdo'],
};
// HDO, 1/12/2026: quien tilda "el Senado no aceptaría los cambios" ve a los 41 que votaron a favor y desmarca a los que
// cambiarían de opinión; quien tilda el del sector elige cuál (petrolero o aceitero).
export const SECTORES = ['petrolero', 'aceitero'];
const MAX_TEXTO = 4000;
const MAX_OTRO = 400; // largo de cada cambio que escribe la persona
const MAX_OTROS = 12; // cuántos puede agregar
const MINUTOS_POR_DEFECTO = 20;

export class SinConsulta extends Error {}
export class AccesoCerrado extends Error {}

/** Cuántos minutos queda abierta la página para quien todavía no respondió. */
export const minutos = () => Number(process.env.CONSULTA_MINUTOS) > 0 ? Number(process.env.CONSULTA_MINUTOS) : MINUTOS_POR_DEFECTO;

const carpeta = () => process.env.CONSULTA_CARPETA || path.join(os.homedir(), '.cache', 'explorarg', 'consulta');
const leer = (nombre) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(carpeta(), nombre), 'utf8'));
  } catch {
    return null;
  }
};
const escribir = (nombre, datos) => fs.writeFileSync(path.join(carpeta(), nombre), JSON.stringify(datos, null, 2));

export const COLECCION = 'consulta';
const enVercel = () => Boolean(process.env.VERCEL);

function coleccion() {
  if (!hayLlave()) throw new SinConsulta('Falta la llave del servidor para leer la consulta.');
  return getFirestore(app()).collection(COLECCION);
}

/** Todo lo de un destinatario: { nombre, biocombustible, ..., respuesta, accesos }; null si la clave no existe. */
async function leerUno(clave) {
  if (typeof clave !== 'string' || !/^[A-Za-z0-9_-]{4,80}$/.test(clave)) return null;
  if (enVercel()) {
    const doc = await coleccion().doc(clave).get();
    return doc.exists ? { accesos: [], respuesta: null, respuesta2: null, ...doc.data() } : null;
  }
  const lista = leer('destinatarios.json');
  if (!lista) throw new SinConsulta('Falta la lista de destinatarios.');
  if (!Object.hasOwn(lista, clave)) return null;
  return {
    ...lista[clave],
    respuesta: (leer('respuestas.json') || {})[clave] || null,
    respuesta2: (leer('respuestas2.json') || {})[clave] || null,
    accesos: (leer('accesos.json') || {})[clave] || [],
  };
}

/** Guarda la respuesta y los accesos de un destinatario (lo demás no se toca). */
async function escribirUno(clave, { respuesta, respuesta2, accesos }) {
  if (enVercel()) {
    // la segunda respuesta se escribe solo si existe: así no se crea el campo en quien todavía no la ve
    await coleccion().doc(clave).set({ respuesta: respuesta ?? null, accesos, ...(respuesta2 ? { respuesta2 } : {}) }, { merge: true });
    return;
  }
  const todos = leer('accesos.json') || {};
  todos[clave] = accesos;
  escribir('accesos.json', todos);
  if (respuesta) {
    const respuestas = leer('respuestas.json') || {};
    respuestas[clave] = respuesta;
    escribir('respuestas.json', respuestas);
  }
  if (respuesta2) {
    const segundas = leer('respuestas2.json') || {};
    segundas[clave] = respuesta2;
    escribir('respuestas2.json', segundas);
  }
}

// El modo de prueba de «Referentes de la industria» se abre sin ingresar con un enlace que lleva una clave al azar
// (HDO, 1/12/2026). La clave no está en el repositorio: en esta Mac, config.json ({ "vista": "..." }) en la carpeta de
// la consulta; publicado, Firestore, documento consulta_config/prueba.
let config = null;
async function leerConfig() {
  if (!config || Date.now() > config.hasta) {
    const valor = enVercel()
      ? ((await getFirestore(app()).collection('consulta_config').doc('prueba').get()).data() ?? {})
      : (leer('config.json') ?? {});
    config = { valor, hasta: Date.now() + 5 * 60_000 };
  }
  return config.valor;
}
const claveDeLaVista = async () => (await leerConfig()).vista ?? null;
export async function esLaVistaDePrueba(clave) {
  if (typeof clave !== 'string' || clave.length < 12) return false;
  const valor = await claveDeLaVista();
  return Boolean(valor) && clave === valor;
}
// El estado actual del ejercicio (HDO, 1/12/2026): la misma página con las respuestas que haya hasta ese momento, sin
// esperar el mínimo, y con el seguimiento persona por persona. Se abre solo con un enlace que lleva otra clave al azar,
// guardada en el mismo lugar (campo `estado`); no figura en el sitio.
export async function esLaClaveDelEstado(clave) {
  if (typeof clave !== 'string' || clave.length < 24) return false;
  const valor = (await leerConfig()).estado ?? null;
  return Boolean(valor) && clave === valor;
}

// La segunda consulta: hasta que HDO la abra a todos, solo la ven los destinatarios de prueba.
const veSegunda = async (d) => Boolean(d.prueba) || (await leerConfig()).segunda === 'todos';

/** Todos los destinatarios, con su respuesta y sus accesos: { clave: {...} }. */
async function leerTodos() {
  if (enVercel()) {
    const docs = await coleccion().get();
    return Object.fromEntries(docs.docs.map((d) => [d.id, { accesos: [], respuesta: null, respuesta2: null, ...d.data() }]));
  }
  const lista = leer('destinatarios.json');
  if (!lista) throw new SinConsulta('Falta la lista de destinatarios.');
  const respuestas = leer('respuestas.json') || {};
  const segundas = leer('respuestas2.json') || {};
  const accesos = leer('accesos.json') || {};
  return Object.fromEntries(Object.keys(lista).map((k) => [k, { ...lista[k], respuesta: respuestas[k] || null, respuesta2: segundas[k] || null, accesos: accesos[k] || [] }]));
}

// Cuándo se cierra ese acceso: a los N minutos, salvo que ya hubiera una respuesta (a cualquiera de las dos consultas)
// o la haya dejado en ese acceso
const limite = (a) => new Date(a.inicio).getTime() + minutos() * 60_000;
const vence = (a) => (a.habia || a.habia2 || a.cambios.length || a.cambios2?.length ? null : new Date(limite(a)).toISOString());

/**
 * Qué pasó en ese acceso: 'respondio', 'cambio', 'sin_cambios', 'no_respondio' o 'abierto'.
 * Sin `conSegunda` mira solo la primera consulta (es lo que cuenta «Referentes de la industria»); con `conSegunda`,
 * las dos (es lo que ve la persona en su tabla de accesos).
 */
function resultado(a, esElUltimo, ahora = Date.now(), conSegunda = false) {
  const cambio = a.cambios.length || (conSegunda && a.cambios2?.length);
  const habia = a.habia || (conSegunda && a.habia2);
  if (cambio) return habia ? 'cambio' : 'respondio';
  if (habia) return 'sin_cambios';
  if (limite(a) <= ahora) return 'no_respondio';
  return esElUltimo ? 'abierto' : 'no_respondio'; // volvió a entrar antes de tiempo: aquel acceso terminó sin respuesta
}

// `referentes`: adónde lleva el enlace del pie. A un destinatario de prueba lo lleva al modo de prueba (HDO, 1/12/2026).
async function vista(d) {
  const claveV = d.prueba ? await claveDeLaVista() : null;
  const segunda = await veSegunda(d);
  return {
    // la segunda consulta: null para quien todavía no la ve (la página queda como estaba)
    segunda: segunda ? { respuesta: d.respuesta2 || null } : null,
    referentes: `/referentes-de-la-industria${claveV ? `?vista=${claveV}` : ''}`,
    nombre: d.nombre,
    biocombustible: d.biocombustible,
    presentacion: d.presentacion || null,
    respuesta: d.respuesta || null,
    minutos: minutos(),
    total: Number(process.env.CONSULTA_TOTAL) || 62, // a cuántas personas se les envió (HDO: 62)
    accesos: d.accesos.map((a, i) => ({
      n: a.n,
      inicio: a.inicio,
      resultado: resultado(a, i === d.accesos.length - 1, Date.now(), segunda),
      cambios: [...a.cambios, ...(segunda ? a.cambios2 || [] : [])].sort((x, y) => x.hora.localeCompare(y.hora)).map((c) => ({ hora: c.hora, detalle: c.detalle })),
    })),
  };
}

/** Anota un acceso nuevo y devuelve todo lo que la página necesita; null si la clave no existe. */
export async function entrar(clave) {
  const d = await leerUno(clave);
  if (!d) return null;
  const acceso = { n: d.accesos.length + 1, inicio: new Date().toISOString(), habia: Boolean(d.respuesta), cambios: [] };
  if (d.respuesta2) acceso.habia2 = true;
  d.accesos = [...d.accesos, acceso];
  await escribirUno(clave, d);
  return { ...(await vista(d)), acceso: acceso.n, vence: vence(acceso) };
}

/** Lo mismo, sin anotar un acceso (para refrescar la tabla después de guardar o al cerrarse). */
export async function estado(clave) {
  const d = await leerUno(clave);
  return d ? await vista(d) : null;
}

const SI_NO = { si: 'Sí', no: 'No' };
// Qué cambió entre una respuesta y la siguiente, por pregunta (solo lo que cambió)
function diferencias(antes, ahora) {
  const a = antes || {};
  const d = [];
  if (a.postura !== ahora.postura) d.push({ campo: 'postura', antes: a.postura ?? null, despues: ahora.postura });
  // cada cambio pedido, con su porcentaje si lo lleva
  const pedidos = (r) => (r.cambios || []).map((c) => ({ clave: c, pct: r.porcentajes?.[c] ?? null }));
  if (JSON.stringify(pedidos(a)) !== JSON.stringify(pedidos(ahora))) d.push({ campo: 'cambios', antes: pedidos(a), despues: pedidos(ahora) });
  if (JSON.stringify(a.otrosCambios || []) !== JSON.stringify(ahora.otrosCambios)) d.push({ campo: 'otros_cambios', antes: a.otrosCambios || [], despues: ahora.otrosCambios });
  for (const campo of ['aceptaA', 'aceptaB']) {
    if ((a[campo] ?? null) !== ahora[campo]) d.push({ campo, antes: a[campo] ? SI_NO[a[campo]] : null, despues: ahora[campo] ? SI_NO[ahora[campo]] : null });
  }
  if (JSON.stringify(a.motivos || []) !== JSON.stringify(ahora.motivos)) d.push({ campo: 'motivos', antes: a.motivos || [], despues: ahora.motivos });
  for (const m of Object.keys(RAZONES_HECHAS)) {
    const [x, y] = [a.tildadas?.[m] || [], ahora.tildadas[m] || []];
    if (JSON.stringify(x) !== JSON.stringify(y)) d.push({ campo: `tildadas_${m}`, antes: x, despues: y });
  }
  if (JSON.stringify(a.senadores || []) !== JSON.stringify(ahora.senadores)) d.push({ campo: 'senadores', antes: a.senadores || [], despues: ahora.senadores });
  if ((a.sector || null) !== ahora.sector) d.push({ campo: 'sector', antes: a.sector || null, despues: ahora.sector });
  for (const m of MOTIVOS) {
    const [x, y] = [a.razones?.[m] || '', ahora.razones[m] || ''];
    if (x !== y) d.push({ campo: `razon_${m}`, antes: x || null, despues: y || null });
  }
  for (const campo of ['razon', 'texto']) {
    // HDO, 1/12/2026: la tabla muestra el texto que la persona había escrito, no solo que lo cambió
    if ((a[campo] || '') !== ahora[campo]) d.push({ campo, antes: a[campo] || null, despues: ahora[campo] || null });
  }
  return d;
}

/** Guarda (o reemplaza) la respuesta de esa clave dentro de ese acceso. Devuelve el estado nuevo. */
export async function guardarRespuesta(clave, cuerpo) {
  const d = await leerUno(clave);
  if (!d) return null;
  // HDO, 4/12/2026: "no se puede permitir al usuario realizar cambios a la respuesta de su primera consulta". Para quien ya
  // ve la segunda consulta, la respuesta a la primera queda fija: quien no la había respondido puede hacerlo una vez.
  if (d.respuesta && (await veSegunda(d))) throw new RangeError('Su respuesta a la primera consulta quedó registrada y ya no se puede modificar.');
  const postura = POSTURAS.includes(cuerpo?.postura) ? cuerpo.postura : null;
  if (!postura) throw new RangeError('Falta contestar la primera pregunta.');
  const acceso = d.accesos.find((a) => a.n === Number(cuerpo.acceso));
  if (!acceso) throw new RangeError('Volvé a abrir el enlace para responder.');
  const limite = vence(acceso);
  if (limite && new Date(limite).getTime() <= Date.now()) throw new AccesoCerrado('La página se cerró porque pasó el tiempo. Para responder, volvé a abrir el enlace.');

  const cambios = postura === 'con_cambios' && Array.isArray(cuerpo.cambios) ? CAMBIOS.filter((c) => cuerpo.cambios.includes(c)) : [];
  // HDO, 1/12/2026: además de los de la lista, la persona puede escribir otros cambios, de a uno
  const otrosCambios =
    postura === 'con_cambios' && Array.isArray(cuerpo.otrosCambios)
      ? [...new Set(cuerpo.otrosCambios.map((t) => String(t ?? '').slice(0, MAX_OTRO).trim()).filter(Boolean))].slice(0, MAX_OTROS)
      : [];
  const porcentajes = {};
  for (const c of cambios.filter((x) => CON_PORCENTAJE.includes(x))) {
    const pct = Number(cuerpo.porcentajes?.[c]);
    if (!PORCENTAJES.includes(pct)) throw new RangeError('Falta elegir el porcentaje en el cambio de licitación que tildó.');
    porcentajes[c] = pct;
  }
  const siNo = (v) => (v === 'si' || v === 'no' ? v : null);
  const aceptaA = siNo(cuerpo.aceptaA);
  const aceptaB = siNo(cuerpo.aceptaB);
  // la razón solo cuenta si aceptaría un régimen y no el otro
  const razon = aceptaA && aceptaB && aceptaA !== aceptaB ? String(cuerpo.razon ?? '').slice(0, MAX_TEXTO).trim() : '';
  const texto = String(cuerpo.texto ?? '').slice(0, MAX_TEXTO).trim();
  const conMotivos = postura === 'sin_cambios' && d.biocombustible === 'biodiesel';
  const motivos = conMotivos && Array.isArray(cuerpo.motivos) ? MOTIVOS.filter((m) => cuerpo.motivos.includes(m)) : [];
  const razones = Object.fromEntries(motivos.map((m) => [m, String(cuerpo.razones?.[m] ?? '').slice(0, MAX_TEXTO).trim()]).filter(([, t]) => t));
  const hora = new Date().toISOString();
  const tildadas = Object.fromEntries(
    motivos
      .filter((m) => RAZONES_HECHAS[m])
      .map((m) => [m, RAZONES_HECHAS[m].filter((r) => Array.isArray(cuerpo.tildadas?.[m]) && cuerpo.tildadas[m].includes(r))])
      .filter(([, l]) => l.length),
  );
  const enCae = tildadas.cae || [];
  const senadores = enCae.includes('senado_rechaza') && Array.isArray(cuerpo.senadores) ? VOTACION.favor.filter((id) => cuerpo.senadores.includes(id)) : [];
  const sector = enCae.includes('sector') ? (SECTORES.includes(cuerpo.sector) ? cuerpo.sector : SECTORES[0]) : null;
  const respuesta = { postura, motivos, tildadas, senadores, sector, razones, cambios, otrosCambios, porcentajes, aceptaA, aceptaB, razon, texto, guardada: hora };

  const detalle = diferencias(d.respuesta, respuesta);
  if (detalle.length) {
    acceso.cambios.push({ hora, detalle, respuesta }); // con la respuesta entera, para poder reconstruir cada versión
    d.respuesta = respuesta;
    await escribirUno(clave, d);
  }
  return await vista(d);
}

// Qué cambió en la segunda consulta entre una respuesta y la siguiente: por pregunta, por texto escrito y en el espacio libre.
// Los campos llevan adelante "c2:" (una pregunta), "c2t:" (lo escrito en una opción) o son "c2libre": la página los rotula.
function diferencias2(antes, ahora) {
  const a = antes || { r: {}, textos: {}, texto: '' };
  const d = [];
  for (const p of PREGUNTAS2) {
    const [x, y] = [a.r?.[p.id] ?? null, ahora.r[p.id] ?? null];
    if (JSON.stringify(x) !== JSON.stringify(y)) d.push({ campo: `c2:${p.id}`, antes: x, despues: y });
    for (const [v, , pide] of p.opciones) {
      if (!pide) continue;
      const k = `${p.id}.${v}`;
      const [t, u] = [a.textos?.[k] || '', ahora.textos[k] || ''];
      if (t !== u) d.push({ campo: `c2t:${k}`, antes: t || null, despues: u || null });
    }
  }
  if ((a.texto || '') !== ahora.texto) d.push({ campo: 'c2libre', antes: a.texto || null, despues: ahora.texto || null });
  return d;
}

/** Guarda (o reemplaza) la respuesta a la segunda consulta dentro de ese acceso. Devuelve el estado nuevo. */
export async function guardarRespuesta2(clave, cuerpo) {
  const d = await leerUno(clave);
  if (!d) return null;
  if (!(await veSegunda(d))) throw new RangeError('Esa consulta todavía no está abierta.');
  const acceso = d.accesos.find((a) => a.n === Number(cuerpo?.acceso));
  if (!acceso) throw new RangeError('Volvé a abrir el enlace para responder.');
  const cierre = vence(acceso);
  if (cierre && new Date(cierre).getTime() <= Date.now()) throw new AccesoCerrado('La página se cerró porque pasó el tiempo. Para responder, volvé a abrir el enlace.');

  const limpia = normalizar2(cuerpo?.respuesta2);
  const falta = faltan2(limpia.r)[0];
  if (falta) throw new RangeError(`Falta contestar: ${typeof falta.texto === 'string' ? falta.texto : falta.corto}`);
  const hora = new Date().toISOString();
  const respuesta2 = { ...limpia, guardada: hora };
  const detalle = diferencias2(d.respuesta2, respuesta2);
  if (detalle.length) {
    acceso.cambios2 = [...(acceso.cambios2 || []), { hora, detalle, respuesta2 }]; // con la respuesta entera, como en la primera
    d.respuesta2 = respuesta2;
    await escribirUno(clave, d);
  }
  return await vista(d);
}

/**
 * Los resultados para la página «Referentes de la industria» (HDO, 1/12/2026): **con nombres**, y recién cuando hay
 * un mínimo de respuestas (CONSULTA_MINIMO, 15); hasta entonces la página solo dice que se están procesando.
 * Los destinatarios marcados `"prueba": true` se cuentan solo mientras no haya ninguno de verdad cargado.
 * `demo` devuelve personas inventadas, para poder ver la página armada antes de tener respuestas (modo de prueba).
 */
export const minimo = () => Number(process.env.CONSULTA_MINIMO) > 0 ? Number(process.env.CONSULTA_MINIMO) : 15;

// La función de Vercel queda viva entre pedidos: la página de resultados no relee la base en cada visita
const SEGUNDOS_EN_MEMORIA = 60;
let guardado = null;

/** Las personas inventadas del modo de prueba. */
export const ejemplo = () => deEjemplo();

export async function resultados({ demo = false, enVivo = false } = {}) {
  // la vista de ejemplo también anda publicada: son personas inventadas
  if (demo) return deEjemplo();
  if (!enVivo && enVercel() && guardado && Date.now() < guardado.hasta) return guardado.datos;
  const lista = await leerTodos();
  const reales = Object.keys(lista).filter((k) => !lista[k].prueba);
  const claves = reales.length ? reales : Object.keys(lista);
  const invitados = reales.length ? Number(process.env.CONSULTA_TOTAL) || reales.length : claves.length;
  const con = claves.filter((k) => lista[k].respuesta);
  const quien = (k) => ({ nombre: lista[k].nombre, biocombustible: lista[k].biocombustible });
  const ultimo = (k) => lista[k].accesos[lista[k].accesos.length - 1];
  const situacion = (k) => (lista[k].respuesta ? 'respondio' : !lista[k].accesos.length ? 'sin_abrir' : resultado(ultimo(k), true) === 'no_respondio' ? 'no_respondio' : 'abierto');
  let datos;
  if (con.length < minimo() && !enVivo) {
    datos = { estado: 'procesando', invitados, actualizado: new Date().toISOString() };
  } else {
    datos = {
      estado: 'publicado',
      de_prueba: !reales.length,
      invitados,
      personas: con.map((k) => ({ ...quien(k), ...lista[k].respuesta, primera: lista[k].accesos.find((a) => a.cambios.length)?.cambios[0].hora || lista[k].respuesta.guardada })),
      no_respondieron: claves.filter((k) => situacion(k) === 'no_respondio').map(quien),
      sin_abrir: invitados - claves.filter((k) => lista[k].accesos.length).length,
      actualizado: new Date().toISOString(),
    };
  }
  if (enVivo) {
    // no se guarda en memoria: es lo que hay en la base en ese instante
    return {
      ...datos,
      en_vivo: true,
      minimo: minimo(),
      seguimiento: claves.map((k) => ({
        ...quien(k),
        situacion: situacion(k),
        accesos: lista[k].accesos.length,
        primero: lista[k].accesos[0]?.inicio || null,
        ultimo: ultimo(k)?.inicio || null,
        respondio: lista[k].accesos.find((a) => a.cambios.length)?.cambios[0].hora || lista[k].respuesta?.guardada || null,
        cambios: Math.max(lista[k].accesos.reduce((t, a) => t + a.cambios.length, 0) - 1, 0),
      })),
    };
  }
  guardado = { hasta: Date.now() + SEGUNDOS_EN_MEMORIA * 1000, datos };
  return datos;
}

// Personas inventadas, siempre las mismas, para ver la página armada (no son datos: la página lo dice en un cartel)
function deEjemplo() {
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
  const algunos = (l, p) => l.filter(() => azar() < p);
  const personas = [];
  for (let i = 1; i <= 38; i += 1) {
    const biocombustible = azar() < 0.6 ? 'biodiesel' : 'bioetanol';
    const postura = azar() < 0.45 ? 'sin_cambios' : 'con_cambios';
    const cambios = postura === 'con_cambios' ? algunos(CAMBIOS, 0.45) : [];
    const motivos = postura === 'sin_cambios' && biocombustible === 'biodiesel' ? algunos(['posible', 'cae'], 0.7) : [];
    const tildadas = Object.fromEntries(motivos.map((m) => [m, algunos(RAZONES_HECHAS[m], 0.5)]));
    const aceptaA = azar() < 0.75 ? 'si' : 'no';
    const aceptaB = azar() < 0.3 ? 'si' : 'no';
    personas.push({
      nombre: `Referente ${String(i).padStart(2, '0')}`,
      biocombustible,
      postura,
      motivos,
      tildadas,
      senadores: tildadas.cae?.includes('senado_rechaza') ? algunos(VOTACION.favor, 0.08) : [],
      sector: tildadas.cae?.includes('sector') ? SECTORES[azar() < 0.5 ? 0 : 1] : null,
      razones: {},
      cambios,
      porcentajes: Object.fromEntries(cambios.filter((c) => CON_PORCENTAJE.includes(c)).map((c) => [c, PORCENTAJES[Math.floor(azar() * 6)]])),
      aceptaA,
      aceptaB,
      razon: aceptaA !== aceptaB && azar() < 0.6 ? 'Texto de ejemplo: la razón que la persona escribió para aceptar un régimen y no el otro.' : '',
      texto: azar() < 0.2 ? 'Texto de ejemplo del espacio libre.' : '',
      primera: `2026-12-${String(2 + Math.floor(i / 6)).padStart(2, '0')}T12:00:00.000Z`,
    });
  }
  return {
    estado: 'publicado',
    de_ejemplo: true,
    invitados: 62,
    personas,
    no_respondieron: Array.from({ length: 9 }, (_, i) => ({ nombre: `Referente ${39 + i}`, biocombustible: i % 3 ? 'biodiesel' : 'bioetanol' })),
    sin_abrir: 15,
    actualizado: new Date().toISOString(),
  };
}

/**
 * Los resultados de la segunda consulta (HDO, 4/12/2026): "primero en un enlace privado, como antes". «Referentes de la
 * industria» sigue mostrando la primera; esto se entrega solo a quien trae la clave al azar del enlace (campo
 * `resultados2` de la configuración: config.json en esta Mac, consulta_config/prueba publicado). No espera un mínimo de
 * respuestas y trae el seguimiento persona por persona.
 * El seguimiento cuenta los accesos desde que la segunda se abrió a todos (`segunda_desde`, que anota
 * scripts/consulta_segunda.mjs): quien entró después y no la respondió figura como que entró y no respondió.
 */
export async function esLaClaveDeLaSegunda(clave) {
  if (typeof clave !== 'string' || clave.length < 24) return false;
  const valor = (await leerConfig()).resultados2 ?? null;
  return Boolean(valor) && clave === valor;
}

/**
 * Lo que la página pública muestra de la segunda consulta mientras sus resultados van solo por el enlace privado
 * (HDO, 4/12/2026: "lo mismo que estaba antes en Referentes cuando aún no se publicaba"): que se están procesando, y a
 * cuántos se invitó. No entrega ninguna respuesta ni ningún nombre.
 */
export async function enEspera2() {
  const { invitados } = await resultados(); // la misma cuenta de invitados de la primera, que en el sitio queda un minuto en memoria
  return { estado: 'procesando', invitados, actualizado: new Date().toISOString() };
}

/**
 * ¿Los resultados de la segunda consulta ya son públicos? Mientras no (el caso por defecto), el público ve que se están
 * procesando y las respuestas van solo por el enlace privado. Es una llave de paso en la configuración (campo
 * `resultados2_publicos`), que mueve scripts/consulta_segunda.mjs con la orden de HDO: no hace falta publicar el sitio.
 */
export const segundaPublicada = async () => (await leerConfig()).resultados2_publicos === true;

// La versión pública la piden la página y los recuadros insertados en otros sitios: queda un minuto en memoria
let guardado2 = null;

/**
 * `privada`: quien trae la clave del enlace privado. Solo esa vista lleva el seguimiento persona por persona; la pública
 * trae lo mismo que la primera consulta: las respuestas con nombre y quiénes entraron y no respondieron.
 */
export async function resultados2({ demo = false, privada = false } = {}) {
  if (!privada && enVercel() && guardado2 && Date.now() < guardado2.hasta) return guardado2.datos;
  const todo = demo ? deEjemplo2() : await armar2();
  if (privada) return { ...todo, privada: true, publicada: await segundaPublicada() };
  const { seguimiento, ...publico } = todo; // eslint-disable-line no-unused-vars
  guardado2 = { hasta: Date.now() + SEGUNDOS_EN_MEMORIA * 1000, datos: publico };
  return publico;
}

async function armar2() {
  const lista = await leerTodos();
  const reales = Object.keys(lista).filter((k) => !lista[k].prueba);
  const claves = reales.length ? reales : Object.keys(lista);
  const desde = (await leerConfig()).segunda_desde || null;
  const quien = (k) => ({ nombre: lista[k].nombre, biocombustible: lista[k].biocombustible });
  const despues = (k) => lista[k].accesos.filter((a) => !desde || a.inicio >= desde);
  const guardados = (k) => lista[k].accesos.flatMap((a) => a.cambios2 || []);
  const situacion = (k) => {
    if (lista[k].respuesta2) return 'respondio';
    const vio = despues(k);
    if (!vio.length) return 'sin_abrir';
    return limite(vio[vio.length - 1]) > Date.now() ? 'abierto' : 'no_respondio';
  };
  return {
    estado: 'publicado',
    de_prueba: !reales.length,
    invitados: claves.length,
    desde,
    personas: claves.filter((k) => lista[k].respuesta2).map((k) => ({ ...quien(k), ...lista[k].respuesta2, primera: guardados(k)[0]?.hora || lista[k].respuesta2.guardada })),
    no_respondieron: claves.filter((k) => situacion(k) === 'no_respondio').map(quien),
    sin_abrir: claves.filter((k) => situacion(k) === 'sin_abrir').length,
    seguimiento: claves.map((k) => ({
      ...quien(k),
      situacion: situacion(k),
      accesos: despues(k).length,
      primero: despues(k)[0]?.inicio || null,
      ultimo: despues(k)[despues(k).length - 1]?.inicio || null,
      respondio: guardados(k)[0]?.hora || lista[k].respuesta2?.guardada || null,
      cambios: Math.max(guardados(k).length - 1, 0),
    })),
    actualizado: new Date().toISOString(),
  };
}

// Personas inventadas para ver armada la vista de la segunda consulta (no son datos: la página lo dice en un cartel)
function deEjemplo2() {
  let semilla = 11;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
  const personas = [];
  for (let i = 1; i <= 34; i += 1) {
    const r = {};
    const textos = {};
    for (const p of PREGUNTAS2) {
      const valores = p.opciones.map(([v]) => v);
      r[p.id] = p.varias ? valores.filter(() => azar() < 0.3) : valores[Math.floor(azar() * valores.length)];
      for (const [v, , pide] of p.opciones) if (pide && azar() < 0.6) textos[`${p.id}.${v}`] = 'Texto de ejemplo: lo que la persona escribió en esta opción.';
    }
    if (azar() < 0.12) delete r.dictamen;
    personas.push({
      nombre: `Referente ${String(i).padStart(2, '0')}`,
      biocombustible: azar() < 0.65 ? 'biodiesel' : 'bioetanol',
      ...normalizar2({ r, textos, texto: azar() < 0.2 ? 'Texto de ejemplo del espacio libre.' : '' }),
      primera: `2026-12-${String(4 + Math.floor(i / 9)).padStart(2, '0')}T15:00:00.000Z`,
    });
  }
  const resto = (desdeN, cuantos) => Array.from({ length: cuantos }, (_, i) => ({ nombre: `Referente ${desdeN + i}`, biocombustible: i % 3 ? 'biodiesel' : 'bioetanol' }));
  const callaron = resto(35, 12);
  return {
    estado: 'publicado',
    de_ejemplo: true,
    invitados: 69,
    desde: '2026-12-04T17:00:00.000Z',
    personas,
    no_respondieron: callaron,
    sin_abrir: 69 - personas.length - callaron.length,
    seguimiento: [
      ...personas.map((p) => ({ nombre: p.nombre, biocombustible: p.biocombustible, situacion: 'respondio', accesos: 1, primero: p.primera, ultimo: p.primera, respondio: p.primera, cambios: 0 })),
      ...callaron.map((p) => ({ ...p, situacion: 'no_respondio', accesos: 1, primero: '2026-12-05T12:00:00.000Z', ultimo: '2026-12-05T12:00:00.000Z', respondio: null, cambios: 0 })),
      ...resto(47, 23).map((p) => ({ ...p, situacion: 'sin_abrir', accesos: 0, primero: null, ultimo: null, respondio: null, cambios: 0 })),
    ],
    actualizado: new Date().toISOString(),
  };
}

/** Dónde está el video de introducción en esta Mac (null si no está, si la clave no existe o si es el sitio publicado, que usa YouTube). */
export async function rutaVideo(clave, cual = '1') {
  // en esta Mac la página de resultados lo pide sin clave; publicado no se sirve nunca
  if (enVercel() || (clave && !(await leerUno(clave)))) return null;
  const ruta = path.join(carpeta(), cual === '2' ? 'video2.mp4' : 'video.mp4'); // el 2 es el de la segunda consulta
  return fs.existsSync(ruta) ? ruta : null;
}
