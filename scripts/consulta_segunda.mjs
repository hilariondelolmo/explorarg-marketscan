// Abre o cierra la segunda consulta («La ley obliga a un corte, pero prohíbe que se cumpla») para los destinatarios
// de la consulta. Regla de HDO (4/12/2026): primero se revisa en el usuario de prueba; mientras no se abra, la ven
// solo los destinatarios de prueba. Abrirla no cambia ningún enlace: cada uno la encuentra en su página de siempre.
//
//   node scripts/consulta_segunda.mjs            simulacro: dice cómo está y a cuántos alcanza, no toca nada
//   node scripts/consulta_segunda.mjs --abrir    la abre a todos los destinatarios
//   node scripts/consulta_segunda.mjs --cerrar   la deja otra vez solo para los de prueba
//
// Lo corre HDO (o Claude con su orden): escribe en la base de producción (Firestore, documento
// consulta_config/prueba, campo `segunda`) y en la configuración de esta Mac (config.json en la carpeta de la
// consulta), para que el sitio local se comporte igual. No toca respuestas ni accesos.
// El sitio publicado tarda hasta cinco minutos en tomar el cambio (guarda la configuración en memoria ese tiempo).
// Ojo: para quien ve la segunda consulta, la respuesta a la primera queda fija (server/consulta/datos.js).
// Necesita la llave del servidor en ~/.cache/explorarg/firebase-servicio.json y el proyecto en .env.local.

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
if (abrir && cerrar) {
  console.error('Es --abrir o --cerrar, no las dos.');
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
const actual = ((await config.get()).data() ?? {}).segunda ?? null;
const docs = (await base.collection(COLECCION).get()).docs.map((d) => d.data());
const reales = docs.filter((d) => !d.prueba);
const rotulo = (v) => (v === 'todos' ? 'abierta a todos' : 'solo para los destinatarios de prueba');

console.log(`Segunda consulta → Firestore (${proyecto() || 'sin proyecto'})${abrir || cerrar ? '' : '  [simulacro]'}`);
console.log(`  hoy: ${rotulo(actual)}`);
console.log(`  destinatarios en la base: ${docs.length} (${reales.length} reales y ${docs.length - reales.length} de prueba)`);
console.log(`  reales que respondieron la primera consulta: ${reales.filter((d) => d.respuesta).length} (su respuesta queda fija al abrir)`);
console.log(`  reales que ya respondieron la segunda: ${reales.filter((d) => d.respuesta2).length}`);
if (!abrir && !cerrar) process.exit(0);

const valor = abrir ? 'todos' : 'prueba';
await config.set({ segunda: valor }, { merge: true }); // merge: las claves de la vista de prueba y del estado no se tocan
console.log(`  ahora: ${rotulo(valor)} (el sitio publicado lo toma en no más de cinco minutos)`);

// la configuración de esta Mac, para que el sitio local haga lo mismo
const local = path.join(process.env.CONSULTA_CARPETA || path.join(os.homedir(), '.cache', 'explorarg', 'consulta'), 'config.json');
if (existsSync(local)) {
  writeFileSync(local, JSON.stringify({ ...JSON.parse(readFileSync(local, 'utf8')), segunda: valor }, null, 2));
  console.log('  y en esta Mac (config.json de la carpeta de la consulta)');
}
process.exit(0);
