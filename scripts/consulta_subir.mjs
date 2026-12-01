// Sube a Firestore la lista de destinatarios de la consulta «El ejercicio», para que el sitio publicado
// reconozca el enlace de cada uno.
//
//   node scripts/consulta_subir.mjs            simulacro: dice qué subiría, no toca nada
//   node scripts/consulta_subir.mjs --subir    sube de verdad
//
// Lo corre HDO (o Claude con su orden): escribe en la base de producción. La lista no está en el repositorio:
// en esta Mac vive en ~/.cache/explorarg/consulta/destinatarios.json (la arma scripts/consulta_destinatarios.py).
// Sube solo quién es cada uno (nombre, biocombustible, presentación): nunca pisa la respuesta ni los accesos que
// ya estén guardados en la base. Los destinatarios de prueba ("prueba": true) no se suben, salvo con --con-pruebas.
// Necesita la llave del servidor en ~/.cache/explorarg/firebase-servicio.json y el proyecto en .env.local.

import { existsSync, readFileSync } from 'node:fs';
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

const subir = process.argv.includes('--subir');
const conPruebas = process.argv.includes('--con-pruebas');
const { getFirestore } = await import('firebase-admin/firestore');
const { app, estadoCuentas, hayLlave, proyecto } = await import('../server/cuentas/firebase.js');
const { COLECCION } = await import('../server/consulta/datos.js');

const archivo = path.join(process.env.CONSULTA_CARPETA || path.join(os.homedir(), '.cache', 'explorarg', 'consulta'), 'destinatarios.json');
if (!existsSync(archivo)) {
  console.error(`No está ${archivo}: hay que correr scripts/consulta_destinatarios.py.`);
  process.exit(1);
}
const lista = Object.entries(JSON.parse(readFileSync(archivo, 'utf8'))).filter(([, d]) => conPruebas || !d.prueba);
const cuenta = (bio) => lista.filter(([, d]) => d.biocombustible === bio).length;
console.log(`Destinatarios de la consulta → Firestore (${proyecto() || 'sin proyecto'}), colección "${COLECCION}"${subir ? '' : '  [simulacro]'}`);
console.log(`  ${lista.length} destinatarios: ${cuenta('biodiesel')} de biodiésel y ${cuenta('bioetanol')} de bioetanol`);
if (!subir) process.exit(0);
if (estadoCuentas() !== 'real' || !hayLlave()) {
  console.error('Falta el proyecto de Firebase o la llave del servidor: no se puede subir.');
  process.exit(1);
}
const col = getFirestore(app()).collection(COLECCION);
let nuevos = 0;
for (const [clave, d] of lista) {
  const doc = col.doc(clave);
  if (!(await doc.get()).exists) nuevos += 1;
  // merge: la respuesta y los accesos que ya estén en la base no se tocan
  await doc.set({ nombre: d.nombre, biocombustible: d.biocombustible, presentacion: d.presentacion ?? null, prueba: Boolean(d.prueba) }, { merge: true });
}
console.log(`  subidos: ${lista.length} (${nuevos} nuevos, ${lista.length - nuevos} actualizados)`);
process.exit(0);
