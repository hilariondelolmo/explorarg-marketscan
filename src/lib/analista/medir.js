// Analista (Agente Explorarg) - lo que comparten las cuentas del motor.
//
// Los meses, los tramos de tiempo y el acumulador con que cada grupo de datos
// junta sus componentes. Lo usan motor.js (los datos que viajan con la página)
// y bases.js (las bases que la página baja aparte).

// las provincias de las ventas de combustibles y del relevamiento de precios vienen en mayúsculas y sin tilde
export const PROVINCIA_TXT = { 'CIUDAD AUTONOMA DE BUENOS AIRES': 'Ciudad de Buenos Aires', CORDOBA: 'Córdoba', 'ENTRE RIOS': 'Entre Ríos', NEUQUEN: 'Neuquén', 'RIO NEGRO': 'Río Negro', TUCUMAN: 'Tucumán' };

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const mesTxt = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

export function sumarMes(iso, n) {
  const total = Number(iso.slice(0, 4)) * 12 + (Number(iso.slice(5, 7)) - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function mesesEntre(desde, hasta) {
  const out = [];
  for (let m = desde; m <= hasta && out.length < 600; m = sumarMes(m, 1)) out.push(m);
  return out;
}

/** "2025", "ene 2023 a dic 2024", "sep 2026". */
export function periodoTxt(desde, hasta) {
  if (desde === hasta) return mesTxt(desde);
  if (desde.slice(0, 4) === hasta.slice(0, 4) && desde.endsWith('-01') && hasta.endsWith('-12')) return desde.slice(0, 4);
  return `${mesTxt(desde)} a ${mesTxt(hasta)}`;
}

/** mes -> índices de los tramos que lo contienen. */
export function tramosPorMes(tramos) {
  const m = new Map();
  tramos.forEach((t, i) => {
    for (const mes of mesesEntre(t.desde, t.hasta)) {
      if (!m.has(mes)) m.set(mes, []);
      m.get(mes).push(i);
    }
  });
  return m;
}

/** Junta los componentes de una medida por grupo y por tramo; el valor se calcula recién al final. */
export class Acumulador {
  constructor(nTramos, claves) {
    this.n = nTramos;
    this.claves = claves;
    this.grupos = new Map();
    this.total = this.vacio();
  }

  vacio() {
    return Array.from({ length: this.n }, () => Object.fromEntries(this.claves.map((k) => [k, 0])));
  }

  sumar(grupo, tramo, componentes) {
    if (grupo !== null && grupo !== undefined) {
      if (!this.grupos.has(grupo)) this.grupos.set(grupo, this.vacio());
      for (const k of this.claves) this.grupos.get(grupo)[tramo][k] += componentes[k] || 0;
    }
    for (const k of this.claves) this.total[tramo][k] += componentes[k] || 0;
  }
}

/**
 * Un precio por grupo: el de cada mes va ponderado por volumen y, en un tramo de
 * varios meses, se promedian los precios de los meses (como los demás precios del
 * Analista). `delMes` es Map(mes -> Map(grupo o null -> { num, den })).
 */
export function promediarMeses(delMes, tramos) {
  const porMes = tramosPorMes(tramos);
  const acc = new Acumulador(tramos.length, ['suma', 'n']);
  for (const [mes, grupos] of delMes) {
    for (const [k, a] of grupos) {
      if (!(a.den > 0)) continue;
      const destino = k === null ? acc.total : acc.grupos.get(k) ?? acc.grupos.set(k, acc.vacio()).get(k);
      for (const i of porMes.get(mes) ?? []) {
        destino[i].suma += a.num / a.den;
        destino[i].n += 1;
      }
    }
  }
  const promedio = (c) => (c.n > 0 ? c.suma / c.n : null);
  // los decimales, según el tamaño de los valores: un precio de 3 pesos por litro (2010) no se redondea a entero
  const valores = [...acc.total, ...[...acc.grupos.values()].flat()].map(promedio).filter((v) => v);
  const minimo = valores.length ? Math.min(...valores) : 1000;
  return { acc, promedio, decimales: minimo >= 1000 ? 0 : minimo >= 100 ? 1 : 2 };
}

/** Suma un precio ponderado en `delMes` (para el grupo y para el total de lo que pasa los filtros). */
export function ponderar(delMes, mes, grupo, precio, volumen) {
  if (!delMes.has(mes)) delMes.set(mes, new Map());
  for (const k of grupo === undefined || grupo === null ? [null] : [null, grupo]) {
    const a = delMes.get(mes).get(k) ?? { num: 0, den: 0 };
    a.num += volumen * precio;
    a.den += volumen;
    delMes.get(mes).set(k, a);
  }
}
