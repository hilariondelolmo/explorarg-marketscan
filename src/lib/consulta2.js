// La segunda consulta (HDO, 4/12/2026): «La ley obliga a un corte, pero prohíbe que se cumpla».
// Va en la página personal que ya tiene cada destinatario (/ejercicio/<clave>), con su video: el video llega hasta
// el total de los tres años y las preguntas van debajo, con respuestas para elegir.
//
// Este archivo lo leen la página (src/components/consulta/SegundaConsulta.jsx) y el servidor
// (server/consulta/datos.js): acá están las preguntas, las opciones y qué pregunta se muestra según lo respondido.
// No importa nada: tiene que correr igual en el navegador y en la función.
//
// Los textos de las preguntas y de las opciones son un BORRADOR de Claude: los define HDO.
// Reglas de HDO para esta consulta (4/12/2026):
//   - no decimos nosotros quién cubre el volumen que falta: tiene que salir de las respuestas;
//   - sobre la negociación libre del artículo 39 b), la persona responde si ese volumen queda adentro,
//     "para no integradas primero y luego al resto";
//   - eliminar el tope de 50.000 t reduce el problema, no lo resuelve del todo.

/**
 * Lo que falta cada año (toneladas): con la ley tal como está y sin el tope de 50.000 t.
 * La cuenta es la de la página Situación (src/data/situacion_2026_11_19.json: oferentes y capacidades; gas oil de
 * octubre de 2025 a septiembre de 2026, 13.901.639 m³ a 0,885 t por m³), llevada a los tres primeros períodos del
 * artículo 38. El primer año es el publicado; el segundo y el tercero salen de la misma cuenta.
 */
export const FALTANTE = [
  { periodo: 'Primer año', corte: '7,5%', conTope: 193905, sinTope: 67089 },
  { periodo: 'Segundo año', corte: '6,5%', conTope: 107784, sinTope: 17877 },
  { periodo: 'Tercer año', corte: '5,5%', conTope: 21664, sinTope: 0 },
];

// Cada opción: [clave, texto, pregunta que abre un lugar para escribir (si la opción lo pide)]
// `si`: la pregunta se muestra solo si otra tiene alguna de esas respuestas. `varias`: se puede marcar más de una.
// `corto`: cómo se la nombra en la tabla de accesos.
export const PREGUNTAS2 = [
  {
    id: 'dictamen',
    corto: 'Dictamen que apoya',
    texto: '¿Cuál de los dos dictámenes de la Cámara de Diputados apoya?',
    opciones: [
      ['mayoria', 'El de mayoría: igual a la media sanción del Senado.'],
      ['minoria', 'El de minoría: 5% para el segmento no integrado hasta el fin de la ley y 18 meses de adecuación para los grupos económicos.'],
      ['ninguno', 'Ninguno de los dos.'],
      ['sin_posicion', 'Todavía no tengo posición.'],
    ],
  },
  {
    id: 'efecto',
    corto: 'Si tuvo en cuenta el efecto',
    obligatoria: true,
    texto: '¿Tuvo en cuenta este efecto?',
    opciones: [
      ['si', 'Sí, lo tuve en cuenta.'],
      ['no', 'No, no lo había advertido.'],
      ['no_coincide', 'No coincido con la cuenta.', '¿Qué número o qué supuesto de la cuenta no comparte?'],
    ],
  },
  {
    id: 'solucion',
    corto: 'La solución',
    varias: true,
    si: ['efecto', ['si', 'no']],
    texto: {
      si: 'Si lo tuvo en cuenta, ¿cuál es la solución? Puede marcar más de una.',
      no: 'Ahora que lo conoce, ¿cuál sería la solución? Puede marcar más de una.',
    },
    // Las cuatro primeras opciones son de HDO (4/12/2026): sacó "reducir el porcentaje reservado", unió "elevar el 10%" con
    // eliminar el tope y dictó la de los 18 meses. Las tres últimas siguen siendo borrador de Claude.
    opciones: [
      ['tope', 'Eliminar el tope de 50.000 toneladas.'],
      ['tope_limite', 'Eliminar el tope de 50.000 toneladas y elevar el límite del 10%, igual para todos.'],
      ['libre', 'Pasar el volumen que falta a la negociación libre del artículo 39 b).'],
      ['adecuacion', 'Que durante los 18 meses de adecuación no aplique el límite sobre los grupos económicos ni el tope de 50.000 toneladas sobre las empresas elaboradoras independientes.'],
      ['nuevas', 'Que lo abastezcan empresas no integradas nuevas.'],
      ['ninguna', 'El texto no prevé una solución.'],
      ['otra', 'Otra solución.', 'Escríbala con sus palabras.'],
    ],
  },
  {
    id: 'libre',
    corto: 'Si queda en la negociación libre',
    texto: 'El volumen que las empresas no integradas no pueden ofrecer, ¿queda dentro de la negociación libre del artículo 39 b)?',
    opciones: [
      ['si', 'Sí.'],
      ['no', 'No.'],
      ['no_aclara', 'El texto no lo aclara.'],
    ],
  },
  {
    id: 'quien',
    corto: 'Quién puede ofrecer ese volumen',
    si: ['libre', ['si']],
    texto: 'En esa negociación libre, ¿quién puede ofrecer ese volumen?',
    opciones: [
      ['ni_primero', 'Primero las empresas no integradas, por encima de sus límites; y lo que ellas no cubran, el resto de los elaboradores.'],
      ['todos', 'Todos los elaboradores a la vez, integrados y no integrados.'],
      ['integradas', 'Solo las empresas integradas, porque las no integradas ya alcanzaron su límite.'],
      ['otra', 'Otra respuesta.', 'Escríbala con sus palabras.'],
    ],
  },
  {
    id: 'tope',
    corto: 'Eliminar el tope de 50.000 t',
    texto:
      'Eliminar el tope de 50.000 toneladas no resuelve todo el faltante, pero lo reduce de 323.353 a unas 85.000 toneladas en los tres años. ¿Está de acuerdo con eliminarlo?',
    opciones: [
      ['si', 'Sí.'],
      ['con_otros', 'Sí, junto con otros cambios.', '¿Cuáles?'],
      ['no', 'No.', '¿Por qué?'],
    ],
  },
];

const MAX_TEXTO = 4000;

/** ¿Se muestra esa pregunta con lo respondido hasta ahí? */
export const visible = (p, r) => !p.si || p.si[1].includes(r?.[p.si[0]]);

/** El enunciado de la pregunta (algunas cambian según lo que se respondió antes). */
export const enunciado = (p, r) => (typeof p.texto === 'string' ? p.texto : p.texto[r?.[p.si[0]]] || Object.values(p.texto)[0]);

/** ¿Está elegida esa opción? */
export const elegida = (p, r, valor) => (p.varias ? (r?.[p.id] || []).includes(valor) : r?.[p.id] === valor);

/**
 * Deja la respuesta en limpio: solo preguntas que se muestran, solo opciones que existen, y el texto escrito
 * solo en las opciones elegidas que lo piden. Devuelve { r, textos, texto }.
 */
export function normalizar2(cuerpo) {
  const r = {};
  const textos = {};
  for (const p of PREGUNTAS2) {
    if (!visible(p, r)) continue;
    const validas = p.opciones.map(([v]) => v);
    const dado = cuerpo?.r?.[p.id];
    if (p.varias) {
      const lista = validas.filter((v) => Array.isArray(dado) && dado.includes(v));
      if (lista.length) r[p.id] = lista;
    } else if (validas.includes(dado)) {
      r[p.id] = dado;
    }
    for (const [v, , pide] of p.opciones) {
      if (!pide || !elegida(p, r, v)) continue;
      const t = String(cuerpo?.textos?.[`${p.id}.${v}`] ?? '').slice(0, MAX_TEXTO).trim();
      if (t) textos[`${p.id}.${v}`] = t;
    }
  }
  return { r, textos, texto: String(cuerpo?.texto ?? '').slice(0, MAX_TEXTO).trim() };
}

/** Las preguntas que hay que contestar sí o sí y todavía no tienen respuesta. */
export const faltan2 = (r) => PREGUNTAS2.filter((p) => p.obligatoria && visible(p, r) && !r?.[p.id]);
