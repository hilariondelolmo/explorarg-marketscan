import fs from 'node:fs';
import { AccesoCerrado, SinConsulta, enEspera2, entrar, esLaClaveDeLaSegunda, esLaClaveDelEstado, estado, guardarRespuesta, guardarRespuesta2, resultados, resultados2, rutaVideo, segundaPublicada } from '../server/consulta/datos.js';

/**
 * La consulta «El ejercicio» (HDO, 1/12/2026). El candado es la clave del enlace: sin una
 * clave que figure en la lista de destinatarios no se entrega nada, ni el video.
 *
 * POST /api/consulta  { clave, accion: 'entrar' }   -> anota un acceso; devuelve la persona, su respuesta, sus accesos y cuándo se cierra
 * POST /api/consulta  { clave, accion: 'guardar', acceso, postura, cambios, aceptaA, aceptaB, razon, texto } -> el estado nuevo
 * POST /api/consulta  { clave, accion: 'guardar2', acceso, respuesta2: { r, textos, texto } } -> lo mismo, para la segunda consulta (4/12/2026)
 * GET  /api/consulta?clave=...          -> el estado, sin anotar un acceso
 * GET  /api/consulta?clave=...&video=1  -> el video de introducción (video=2: el de la segunda consulta)
 * GET  /api/consulta?resumen=1          -> los resultados con nombres, cuando hay un mínimo de respuestas (&demo=1: personas inventadas, para ver la página)
 * GET  /api/consulta?resumen=1&estado=<clave al azar> -> el estado actual, sin esperar el mínimo, con el seguimiento persona por persona
 * GET  /api/consulta?resumen=2&segunda=<clave al azar> -> los resultados de la segunda consulta, solo con la clave del enlace privado (&demo=1: personas inventadas)
 * GET  /api/consulta?resumen=2            -> sin la clave: solo que se están procesando y a cuántos se invitó (la página pública de la segunda)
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
      const accion = req.body?.accion;
      const datos = accion === 'entrar' ? await entrar(clave) : accion === 'guardar2' ? await guardarRespuesta2(clave, req.body) : await guardarRespuesta(clave, req.body);
      return datos ? res.status(200).json(datos) : invalido();
    }
    if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });
    const parametros = req.query ?? Object.fromEntries(new URL(req.url, 'http://local').searchParams);
    if (parametros.video) return enviarVideo(req, res, await rutaVideo(String(parametros.clave ?? ''), String(parametros.video)));
    // «Referentes de la industria»: desde el 1/12/2026 la puede ver cualquiera (decisión de HDO; antes, solo suscriptores).
    // Con `demo` devuelve las personas inventadas del modo de prueba.
    // Con `estado` y la clave al azar: lo que hay hasta ese momento, sin esperar el mínimo, y el seguimiento persona por
    // persona. Con una clave que no es, responde lo mismo que la página pública.
    // La segunda consulta (4/12/2026): sus resultados se ven solo con el enlace privado. Sin la clave (o con una que no
    // es), la página pública muestra lo mismo que mostraba la primera antes de publicarse: que se están procesando.
    // Desde el 4/12/2026 hay además una llave de paso (resultados2_publicos): cuando HDO la abre, el público ve las
    // respuestas (sin el seguimiento, que queda para el enlace privado).
    if (String(parametros.resumen) === '2') {
      const privada = await esLaClaveDeLaSegunda(String(parametros.segunda ?? ''));
      if (!privada && !(await segundaPublicada())) return res.status(200).json(await enEspera2());
      return res.status(200).json(await resultados2({ demo: privada && Boolean(parametros.demo), privada }));
    }
    if (parametros.resumen) {
      const enVivo = await esLaClaveDelEstado(String(parametros.estado ?? ''));
      return res.status(200).json(await resultados({ demo: Boolean(parametros.demo) && !enVivo, enVivo }));
    }
    const clave = String(parametros.clave ?? '');
    const datos = await estado(clave);
    return datos ? res.status(200).json(datos) : invalido();
  } catch (e) {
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
