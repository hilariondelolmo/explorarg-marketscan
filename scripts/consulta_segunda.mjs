// Abre o cierra la segunda consulta («La ley obliga a un corte, pero prohíbe que se cumpla») para los destinatarios
// de la consulta. Regla de HDO (4/12/2026): primero se revisa en el usuario de prueba; mientras no se abra, la ven
// solo los destinatarios de prueba. Abrirla no cambia ningún enlace: cada uno la encuentra en su página de siempre.
//
//   node scripts/consulta_segunda.mjs            simulacro: dice cómo está y a cuántos alcanza, no toca nada
//   node scripts/consulta_segunda.mjs --abrir    la abre a todos los destinatarios
//   node scripts/consulta_segunda.mjs --cerrar   la deja otra vez solo para los de prueba
//   node scripts/consulta_segunda.mjs --enlace   muestra el enlace privado de los resultados (si no existe la clave, la crea)
//   node scripts/consulta_segunda.mjs --publicar-resultados   los resultados pasan a verse en el sitio (y en los recuadros insertados en otras páginas)
//   node scripts/consulta_segunda.mjs --ocultar-resultados    vuelven a verse solo con el enlace privado; el público ve «Procesando respuestas»
//
// Lo corre HDO (o Claude con su orden): escribe en la base de producción (Firestore, documento
// consulta_config/prueba, campo `segunda`) y en la configuración de esta Mac (config.json en la carpeta de la
// consulta), para que el sitio local se comporte igual. No toca respuestas ni accesos.
// Al abrir anota además cuándo (`segunda_desde`): los resultados cuentan desde ahí quién entró y no respondió.
// Los resultados de la segunda consulta se ven, por ahora, solo con un enlace privado (HDO, 4/12/2026): la clave al
// azar va en el campo `resultados2` de la misma configuración, nunca en el repositorio.
// El sitio publicado tarda hasta cinco minutos en tomar el cambio (guarda la configuración en memoria ese tiempo).
// Ojo: para quien ve la segunda consulta, la respuesta a la primera queda fija (server/consulta/datos.js).
// Necesita la llave del servidor en ~/.cache/explorarg/firebase-servicio.json y el proyecto en .env.local.

import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envLocal = path.join(raiz, '.env.local');
if (existsSync(envLocal)) {
  for (const linea of readFileSync(envLocal, 'utf8').split('\n')) {
    const m = /^(VITE_FIREBASE_PROJECT_ID|FIREBASE_PROJECT_ID|FIREBASE_CLAVE_SERVICIO|CONSULTA_CARPETA)=(.*)$/.exec(linea.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const abrir = process.argv.includes('--abrir');
const cerrar = process.argv.includes('--cerrar');
const enlace = process.argv.includes('--enlace');
const publicar = process.argv.includes('--publicar-resultados');
const ocultar = process.argv.includes('--ocultar-resultados');
if (abrir + cerrar + enlace + publicar + ocultar > 1) {
  console.error('Es una orden por vez: --abrir, --cerrar, --enlace, --publicar-resultados u --ocultar-resultados.');
  process.exit(1);
}
const { getFirestore } = await import('firebase-admin/firestore');
const { app, estadoCuentas, hayLlave, proyecto } = await import('../server/cuentas/firebase.js');
const { COLECCION } = await import('../server/consulta/datos.js');

if (estadoCuentas() !== 'real' || !hayLlave()) {
  console.error('Falta el proyecto de Firebase o la llave del servidor: no se puede leer la base.');
  process.exit(1);
}
const base = getFirestore(app());
const config = base.collection('consulta_config').doc('prueba');
const foto = await config.get();
const guardado = foto.data() ?? {};
const actual = guardado.segunda ?? null;
const docs = (await base.collection(COLECCION).get()).docs.map((d) => d.data());
const reales = docs.filter((d) => !d.prueba);
const rotulo = (v) => (v === 'todos' ? 'abierta a todos' : 'solo para los destinatarios de prueba');

console.log(`Segunda consulta → Firestore (${proyecto() || 'sin proyecto'})${abrir || cerrar || enlace || publicar || ocultar ? '' : '  [simulacro]'}`);
console.log(`  hoy: ${rotulo(actual)}`);
console.log(`  destinatarios en la base: ${docs.length} (${reales.length} reales y ${docs.length - reales.length} de prueba)`);
console.log(`  reales que respondieron la primera consulta: ${reales.filter((d) => d.respuesta).length} (su respuesta queda fija al abrir)`);
console.log(`  reales que ya respondieron la segunda: ${reales.filter((d) => d.respuesta2).length}`);
console.log(`  abierta a todos desde: ${guardado.segunda_desde ?? 'sin anotar'} | enlace privado de resultados: ${guardado.resultados2 ? 'tiene clave' : 'sin clave'}`);
console.log(`  resultados: ${guardado.resultados2_publicos === true ? 'publicados en el sitio' : 'solo con el enlace privado (el público ve «Procesando respuestas»)'}`);
if (!abrir && !cerrar && !enlace && !publicar && !ocultar) process.exit(0);

const cambios = {};
if (abrir || cerrar) {
  cambios.segunda = abrir ? 'todos' : 'prueba';
  if (abrir && actual !== 'todos') cambios.segunda_desde = new Date().toISOString();
} else if (publicar || ocultar) {
  cambios.resultados2_publicos = publicar;
} else {
  if (!guardado.resultados2) cambios.resultados2 = randomBytes(24).toString('base64url');
  // si se abrió antes de que este script anotara la fecha, vale la de la última escritura de la configuración (fue la apertura)
  if (actual === 'todos' && !guardado.segunda_desde) cambios.segunda_desde = foto.updateTime.toDate().toISOString();
}
if (Object.keys(cambios).length) await config.set(cambios, { merge: true }); // merge: las demás claves de la configuración no se tocan
if (abrir || cerrar) console.log(`  ahora: ${rotulo(cambios.segunda)} (el sitio publicado lo toma en no más de cinco minutos)`);
if (cambios.segunda_desde) console.log(`  abierta a todos desde: ${cambios.segunda_desde}`);
if (publicar || ocultar) console.log(`  resultados ahora: ${publicar ? 'publicados en el sitio' : 'solo con el enlace privado'} (el sitio publicado lo toma en no más de cinco minutos)`);

// la configuración de esta Mac, para que el sitio local haga lo mismo
const local = path.join(process.env.CONSULTA_CARPETA || path.join(os.homedir(), '.cache', 'explorarg', 'consulta'), 'config.json');
if (existsSync(local) && Object.keys(cambios).length) {
  writeFileSync(local, JSON.stringify({ ...JSON.parse(readFileSync(local, 'utf8')), ...cambios }, null, 2));
  console.log('  y en esta Mac (config.json de la carpeta de la consulta)');
}
if (enlace) {
  const clave = guardado.resultados2 ?? cambios.resultados2;
  console.log(`  ${cambios.resultados2 ? 'clave nueva creada' : 'la clave ya existía'}. Resultados de la segunda consulta (enlace privado):`);
  console.log(`  https://www.explorarg.com/referentes-de-la-industria?segunda=${clave}`);
}
process.exit(0);
