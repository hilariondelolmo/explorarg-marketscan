import fs from 'node:fs';
import { ErrorDeSesion, exigirSesion } from '../server/cuentas/sesion.js';
import { puedeEntrar } from '../server/reservada/acceso.js';
import { AccesoCerrado, SinConsulta, entrar, estado, ejemplo, esLaVistaDePrueba, guardarRespuesta, resultados, rutaVideo } from '../server/consulta/datos.js';

/**
 * La consulta «El ejercicio» (HDO, 1/12/2026). El candado es la clave del enlace: sin una
 * clave que figure en la lista de destinatarios no se entrega nada, ni el video.
 *
 * POST /api/consulta  { clave, accion: 'entrar' }   -> anota un acceso; devuelve la persona, su respuesta, sus accesos y cuándo se cierra
 * POST /api/consulta  { clave, accion: 'guardar', acceso, postura, cambios, aceptaA, aceptaB, razon, texto } -> el estado nuevo
 * GET  /api/consulta?clave=...          -> el estado, sin anotar un acceso
 * GET  /api/consulta?clave=...&video=1  -> el video de introducción
 * GET  /api/consulta?resumen=1          -> los resultados con nombres, solo para suscriptores, cuando hay un mínimo de respuestas (&demo=1: personas inventadas, para ver la página)
 *
 * Los datos: en esta Mac, archivos fuera del repositorio; publicado, Firestore (server/consulta/datos.js).
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const invalido = () => res.status(404).json({ error: 'Ese enlace no es válido.' });
  try {
    if (req.method === 'POST') {
      const clave = String(req.body?.clave ?? '');
      const datos = req.body?.accion === 'entrar' ? await entrar(clave) : await guardarRespuesta(clave, req.body);
      return datos ? res.status(200).json(datos) : invalido();
    }
    if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
    const parametros = req.query ?? Object.fromEntries(new URL(req.url, 'http://local').searchParams);
    if (parametros.video) return enviarVideo(req, res, await rutaVideo(String(parametros.clave ?? '')));
    if (parametros.resumen) {
      // «Referentes de la industria»: por ahora la ven solo los suscriptores (HDO, 1/12/2026). Los mismos dos
      // candados que el área reservada: una persona logueada, y que figure entre las autorizadas.
      // El modo de prueba (personas inventadas) se abre sin ingresar con su enlace, que lleva una clave al azar.
      if (await esLaVistaDePrueba(String(parametros.demo ?? ''))) return res.status(200).json(ejemplo());
      const sesion = await exigirSesion(req);
      if (!puedeEntrar(sesion)) return res.status(403).json({ error: 'Tu cuenta no está habilitada para ver esta página.', codigo: 'no_autorizado' });
      return res.status(200).json(await resultados({ demo: Boolean(parametros.demo) }));
    }
    const clave = String(parametros.clave ?? '');
    const datos = await estado(clave);
    return datos ? res.status(200).json(datos) : invalido();
  } catch (e) {
    if (e instanceof ErrorDeSesion) return res.status(e.estadoHttp).json({ error: e.message, codigo: e.codigo });
    if (e instanceof SinConsulta) return res.status(503).json({ error: e.message });
    if (e instanceof AccesoCerrado) return res.status(410).json({ error: e.message, codigo: 'cerrada' });
    if (e instanceof RangeError) return res.status(400).json({ error: e.message });
    throw e;
  }
}

// El video, por partes cuando el navegador las pide (hace falta para adelantar y para Safari)
function enviarVideo(req, res, ruta) {
  if (!ruta) return res.status(404).json({ error: 'Falta el video.' });
  const total = fs.statSync(ruta).size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let desde = 0;
  let hasta = total - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) {
      desde = Number(m[1]);
      if (m[2]) hasta = Math.min(Number(m[2]), total - 1);
    } else {
      desde = Math.max(total - Number(m[2]), 0);
    }
    if (desde > hasta) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${desde}-${hasta}/${total}`);
  } else {
    res.statusCode = 200;
  }
  res.setHeader('Content-Type', 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', hasta - desde + 1);
  return fs.createReadStream(ruta, { start: desde, end: hasta }).pipe(res);
}
