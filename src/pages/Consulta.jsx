import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SENADORES, VOTACION } from '../data/mapa-recinto.js';
import { videoDeLaSegunda, videoDelEjercicio } from '../lib/consulta.js';
import { PREGUNTAS2 } from '../lib/consulta2.js';
import SegundaConsulta from '../components/consulta/SegundaConsulta.jsx';
import './Page.css';
import './Consulta.css';

// La consulta «El ejercicio» (/ejercicio/<clave>; HDO, 1/12/2026). No está en el menú: cada
// destinatario entra con su enlace. La clave la controla el servidor (api/consulta.js), que
// recién entonces entrega quién es, qué biocombustible elabora, el video y su respuesta.
// La persona puede volver al mismo enlace y cambiar lo que respondió.
// Los textos de las opciones y la lista de cambios son un borrador: los define HDO.
// Desde el 4/12/2026 la misma página puede llevar arriba la segunda consulta (SegundaConsulta.jsx): el servidor la
// entrega solo a quien ya la puede ver (por ahora, los destinatarios de prueba); para el resto la página no cambia.

const BIO = { biodiesel: 'Biodiésel', bioetanol: 'Bioetanol' };
// HDO, 1/12/2026: tres preguntas. 1) sin saber qué régimen le va a tocar, ¿aprobar tal como vino o proponer cambios?;
// 2) ¿aceptaría para su biocombustible el régimen A? ¿y el B?; 3) si aceptaría uno y no el otro, ¿qué razón justifica la diferencia?
export const POSTURAS = [
  ['sin_cambios', 'Pediría aprobarla tal como vino.'],
  ['con_cambios', 'Propondría cambios.'],
];
const SI_NO = [
  ['si', 'Sí'],
  ['no', 'No'],
];
// Textos de HDO (1/12/2026); los segmentos se llaman reservado y libre; el último punto va textual, con "integrada o no integrada" (HDO). En los dos de licitación la persona elige el porcentaje ({pct}): de 50 a 100, de a 10.
const LICITACION = 'Las empresas mezcladoras deberán adjudicar por licitación pública, abierta y de libre concurrencia, sin exclusiones arbitrarias, el {pct} de su demanda anual de cantidades correspondientes al segmento';
export const CAMBIOS = [
  ['limite_grupo', 'Eliminar el tope de 50.000 toneladas que afecta a las empresas elaboradoras independientes, para que el límite de participación sea efectivamente igual para las empresas elaboradoras independientes y los grupos económicos'],
  ['limite_todas', 'El límite de participación debe aplicar sobre todas las empresas, sean del segmento reservado o del segmento libre'],
  ['reserva', 'El segmento reservado debe mantenerse constante, sin reducciones'],
  ['vencimiento', 'Quitar la fecha de vencimiento de la parte reservada'],
  ['licitacion_ni', `${LICITACION} reservado`],
  ['licitacion_libre', `${LICITACION} libre`],
  ['segunda_generacion', 'Incorporar biocombustible de segunda generación en ambos segmentos'],
  ['condicion', 'La condición de empresa integrada o no integrada se determina exclusivamente en función de que la materia prima que utiliza sea producida por la propia empresa o por empresas pertenecientes a grupos económicos vinculados'],
  ['retroactividad', 'Quitar la retroactividad en la definición de Grupo Económico'],
  ['adecuacion', 'Otorgar a los Grupos Económicos 18 meses de plazo de adecuación'],
];
const PORCENTAJES = [50, 60, 70, 80, 90, 100];
const SECTORES = ['petrolero', 'aceitero'];
// Los 41 senadores que votaron a favor en general el 17/9/2026 (acta 15), por apellido
const A_FAVOR = VOTACION.favor.map((id) => SENADORES.find((x) => x.id === id)).filter(Boolean).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
const nombreSenador = (id) => A_FAVOR.find((x) => x.id === id)?.nombre || id;
// HDO, 1/12/2026: a quien elabora biodiésel y pide aprobarla tal como vino se le pregunta qué motiva el pedido.
// Cada motivo abre un lugar para que exponga sus razones; la pregunta de cada uno es neutra (borrador, la define HDO).
export const MOTIVOS = [
  ['posible', 'Esta es la ley posible.'],
  ['cae', 'Si se introducen cambios, la ley se cae.'],
  ['otro', 'Otro motivo.'],
];
// HDO, 1/12/2026: no hacerles escribir los motivos: dárselos hechos para tildar, y dejar siempre el lugar para el que quiera escribir.
// Las razones de cada motivo son un borrador: las define HDO.
export const RAZONES_HECHAS = {
  posible: [
    ['acuerdo', 'Es el resultado de un acuerdo entre los sectores, y no hay otro acuerdo a la vista.'],
    ['votos', 'Es el texto que hoy tiene los votos.'],
    ['descartadas', 'Se evaluaron otras alternativas y se descartaron.'],
    ['sin_alternativas', 'No se evaluaron otras alternativas.'],
    ['tiempo', 'Mejorarla llevaría un tiempo que el sector no tiene.'],
  ],
  cae: [
    ['senado_rechaza', 'El Senado no aceptaría los cambios.'],
    ['ejecutivo', 'El Poder Ejecutivo dejaría de apoyarla.'],
    ['sector', 'El sector {sector} no admite cambios, y sin su aprobación la ley no pasa.'],
    ['acuerdo', 'Se rompería el acuerdo alcanzado.'],
  ],
};
// los cambios de la primera lista (borrador), para que el historial de las pruebas se siga leyendo
const CAMBIOS_VIEJOS = { tope: 'Eliminar el tope fijo en toneladas por empresa', limite_igual: 'El mismo límite de participación para todas las empresas', subasta: 'Que el aumento del corte se asigne por subasta entre los dos segmentos' };
const fecha = (iso) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });

// Cada vez que se abre el enlace cuenta como un acceso. En desarrollo React monta la página dos veces:
// con esta lista el segundo montaje reusa el pedido del primero y no se anota un acceso de más.
const ENTRADAS = new Map();
function entrar(clave) {
  if (!ENTRADAS.has(clave)) {
    ENTRADAS.set(
      clave,
      fetch('/api/consulta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave, accion: 'entrar' }) }).then(
        async (r) => ({ ok: r.ok, codigo: r.status, datos: await r.json().catch(() => ({})) }),
      ),
    );
  }
  return ENTRADAS.get(clave);
}

const ROTULO_POSTURA = Object.fromEntries(POSTURAS);
const ROTULO_CAMBIO = { ...CAMBIOS_VIEJOS, ...Object.fromEntries(CAMBIOS) };
// el texto de un cambio pedido, con su porcentaje (en el historial viejo viene solo la clave)
const cambioEscrito = (c) => (typeof c === 'string' ? ROTULO_CAMBIO[c] || c : (ROTULO_CAMBIO[c.clave] || c.clave).replace('{pct}', `${c.pct ?? PORCENTAJES[0]}%`));
const RESULTADO = {
  respondio: 'Respondió',
  cambio: 'Cambió su respuesta',
  sin_cambios: 'Entró y no cambió nada',
  no_respondio: 'Entró y decidió no responder',
  abierto: 'Acceso en curso',
};
// Un renglón por cada cosa que cambió en un guardado
function renglon({ campo, antes, despues }) {
  const de = (a, d) => (a ? `de «${a}» a «${d ?? 'sin respuesta'}»` : `«${d}»`);
  if (campo === 'postura') return `Pregunta 1: ${de(ROTULO_POSTURA[antes], ROTULO_POSTURA[despues])}`;
  if (campo === 'cambios') return `Cambios pedidos: ${despues.length ? despues.map(cambioEscrito).join('; ') : 'ninguno'}`;
  if (campo === 'otros_cambios') return `Otros cambios que escribió: ${despues.length ? despues.map((t) => `«${t}»`).join(' ') : 'ninguno'}`;
  if (campo === 'aceptaA') return `Pregunta 2, régimen A: ${de(antes, despues)}`;
  if (campo === 'motivos') return `Motivos para aprobarla sin cambios: ${despues.length ? despues.map((m) => `«${MOTIVOS.find(([v]) => v === m)?.[1] || m}»`).join(' ') : 'ninguno'}`;
  if (campo === 'aceptaB') return `Pregunta 2, régimen B: ${de(antes, despues)}`;
  // los dos espacios de texto: se muestra lo que la persona había escrito (HDO, 1/12/2026)
  if (campo === 'senadores') return despues.length ? `Senadores que cambiarían y votarían en contra: ${despues.map(nombreSenador).join(', ')}` : 'Senadores que cambiarían su voto: ninguno marcado';
  if (campo === 'sector') return despues ? `Sector que no admite cambios: ${de(antes, despues)}` : 'Sector que no admite cambios: lo quitó';
  if (campo.startsWith('tildadas_')) {
    const m = campo.slice(9);
    const texto = (l) => l.map((r) => `«${(RAZONES_HECHAS[m]?.find(([v]) => v === r)?.[1] || r).replace('{sector} ', '')}»`).join(' ');
    return `Razones tildadas en «${MOTIVOS.find(([v]) => v === m)?.[1]}»: ${despues.length ? texto(despues) : 'ninguna'}`;
  }
  // la segunda consulta: "c2:<pregunta>" es lo que eligió; "c2t:<pregunta>.<opción>" y "c2libre", lo que escribió
  if (campo.startsWith('c2:')) {
    const p = PREGUNTAS2.find((x) => x.id === campo.slice(3));
    const rot = (v) => p?.opciones.find(([x]) => x === v)?.[1] || v;
    const escrito = Array.isArray(despues) ? (despues.length ? despues.map((v) => `«${rot(v)}»`).join(' ') : 'ninguna') : despues == null ? 'sin respuesta' : `«${rot(despues)}»`;
    return `Segunda consulta · ${p?.corto || campo}: ${escrito}`;
  }
  let segunda = null;
  if (campo.startsWith('c2t:')) {
    const [id, valor] = campo.slice(4).split('.');
    segunda = `Segunda consulta · lo que escribió en «${PREGUNTAS2.find((x) => x.id === id)?.opciones.find(([x]) => x === valor)?.[1] || valor}»`;
  }
  if (campo === 'c2libre') segunda = 'Segunda consulta · el espacio libre';
  const motivo = campo.startsWith('razon_') ? MOTIVOS.find(([v]) => `razon_${v}` === campo)?.[1] : null;
  const cual = segunda || (motivo ? `Lo que escribió en «${motivo}»` : campo === 'razon' ? 'Pregunta 3, la razón' : 'El espacio libre');
  return (
    <>
      {cual}: {!despues ? 'lo borró' : antes ? 'lo modificó' : 'lo escribió'}
      {antes && <q className="cons-texto antes">{antes}</q>}
      {despues && <q className="cons-texto">{despues}</q>}
    </>
  );
}


export default function Consulta() {
  const { clave } = useParams();
  const [estado, setEstado] = useState(clave ? 'cargando' : 'sin_clave');
  const [persona, setPersona] = useState(null);
  const [postura, setPostura] = useState(null);
  const [cambios, setCambios] = useState([]);
  const [porcentajes, setPorcentajes] = useState({});
  const [otrosCambios, setOtrosCambios] = useState([]);
  const [aceptaA, setAceptaA] = useState(null);
  const [aceptaB, setAceptaB] = useState(null);
  const [razon, setRazon] = useState('');
  const [texto, setTexto] = useState('');
  const [motivos, setMotivos] = useState([]);
  const [razones, setRazones] = useState({});
  const [tildadas, setTildadas] = useState({});
  const [senadores, setSenadores] = useState([]); // los que cambiarían su voto
  const [sector, setSector] = useState(SECTORES[0]);
  const [guardada, setGuardada] = useState(null); // fecha de la respuesta guardada
  const [tocada, setTocada] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [vence, setVence] = useState(null); // cuándo se cierra la página si no responde

  // que los buscadores no la listen
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    if (!clave) return undefined;
    let vigente = true;
    entrar(clave)
      .then(({ ok, codigo, datos }) => {
        if (!vigente) return;
        if (!ok) return setEstado(codigo === 404 ? 'sin_clave' : 'error');
        setPersona(datos);
        if (datos.respuesta) {
          setPostura(datos.respuesta.postura);
          setCambios((datos.respuesta.cambios || []).filter((c) => CAMBIOS.some(([v]) => v === c)));
          setPorcentajes(datos.respuesta.porcentajes || {});
          setOtrosCambios(datos.respuesta.otrosCambios || []);
          setAceptaA(datos.respuesta.aceptaA || null);
          setAceptaB(datos.respuesta.aceptaB || null);
          setRazon(datos.respuesta.razon || '');
          setTexto(datos.respuesta.texto || '');
          setMotivos(datos.respuesta.motivos || []);
          setRazones(datos.respuesta.razones || {});
          setTildadas(datos.respuesta.tildadas || {});
          setSenadores(datos.respuesta.senadores || []);
          setSector(datos.respuesta.sector || SECTORES[0]);
          setGuardada(datos.respuesta.guardada);
        }
        setVence(datos.vence);
        setEstado('lista');
      })
      .catch(() => vigente && setEstado('error'));
    return () => {
      vigente = false;
    };
  }, [clave]);

  // Regla de HDO: si entró y a los N minutos no respondió, la página se cierra; el acceso vale igual
  const cerrar = () => {
    setEstado('cerrada');
    fetch(`/api/consulta?clave=${encodeURIComponent(clave)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((datos) => datos && setPersona((p) => ({ ...p, accesos: datos.accesos })))
      .catch(() => {});
  };
  useEffect(() => {
    if (!vence || estado !== 'lista') return undefined;
    const reloj = setTimeout(cerrar, Math.max(new Date(vence).getTime() - Date.now(), 0));
    return () => clearTimeout(reloj);
  }, [vence, estado]); // eslint-disable-line react-hooks/exhaustive-deps

  const tocar = (f) => (v) => {
    f(v);
    setTocada(true);
    setError('');
  };

  const guardar = async () => {
    setGuardando(true);
    setError('');
    try {
      const r = await fetch('/api/consulta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clave, accion: 'guardar', acceso: persona.acceso, postura, cambios, porcentajes: { licitacion_ni: PORCENTAJES[0], licitacion_libre: PORCENTAJES[0], ...porcentajes }, aceptaA, aceptaB, razon, texto, otrosCambios, motivos, razones, tildadas, senadores, sector }),
      });
      const datos = await r.json().catch(() => ({}));
      if (r.status === 410) return cerrar();
      if (!r.ok) throw new Error(datos.error || 'No se pudo guardar.');
      setPersona((p) => ({ ...p, accesos: datos.accesos }));
      setCambios(datos.respuesta.cambios);
      setPorcentajes(datos.respuesta.porcentajes || {});
      setOtrosCambios(datos.respuesta.otrosCambios || []);
      setGuardada(datos.respuesta.guardada);
      setVence(null); // ya respondió: la página no se cierra
      setTocada(false);
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  if (estado === 'cerrada') {
    return (
      <section className="page-section cons">
        <div className="container">
          <h1>Esta página se cerró</h1>
          <p className="cons-intro">
            Pasaron {persona.minutos} minutos sin una respuesta. El acceso quedó registrado: entró y decidió no responder. Si quiere responder, puede volver
            a abrir su enlace.
          </p>
          <Accesos accesos={persona.accesos} />
        </div>
      </section>
    );
  }

  if (estado !== 'lista') {
    return (
      <section className="page-section cons">
        <div className="container">
          <h1>El ejercicio</h1>
          <p className="cons-intro">
            {estado === 'cargando' && 'Cargando...'}
            {estado === 'sin_clave' && 'Esta página es personal: se entra con el enlace que recibió cada destinatario. Si recibiste el tuyo, abrilo tal como llegó.'}
            {estado === 'error' && 'No se pudo abrir la consulta. Probá de nuevo en unos minutos.'}
          </p>
        </div>
      </section>
    );
  }

  const pideCambios = postura === 'con_cambios';
  const pideMotivos = postura === 'sin_cambios' && persona.biocombustible === 'biodiesel';
  const distinto = aceptaA && aceptaB && aceptaA !== aceptaB;
  // HDO, 4/12/2026: con la segunda consulta en la página, la respuesta a la primera queda fija (el candado está en el servidor).
  // Quien no la había respondido puede hacerlo una vez; al guardarla, queda fija también.
  const fija = Boolean(persona.segunda && guardada);

  return (
    <section className="page-section cons">
      <div className="container">
        {/* La segunda consulta (4/12/2026), solo para quien ya la puede ver; la primera queda debajo, como estaba */}
        {persona.segunda && (
          <SegundaConsulta
            clave={clave}
            persona={persona}
            fecha={fecha}
            hayVideo={Boolean(videoDeLaSegunda(clave))}
            video={<Video clave={clave} v={videoDeLaSegunda(clave)} titulo="La ley obliga a un corte, pero prohíbe que se cumpla" />}
            alGuardar={(datos) => {
              setPersona((p) => ({ ...p, accesos: datos.accesos, segunda: datos.segunda }));
              setVence(null); // ya respondió: la página no se cierra
            }}
            alCerrar={cerrar}
          />
        )}
        {persona.segunda ? (
          <>
            <p className="cons-cual otra">Primera consulta</p>
            <h2 className="cons-h">La pregunta que todavía nadie le hizo</h2>
          </>
        ) : (
          <h1>La pregunta que todavía nadie le hizo</h1>
        )}
        {/* Texto de entrada de HDO (1/12/2026) */}
        {!persona.segunda && <p className="cons-nombre">{persona.nombre}</p>}
        <p className="cons-intro">
          Usted integra un grupo cuidadosamente seleccionado de solo {persona.total} referentes del sector de los biocombustibles invitados a participar de este
          ejercicio.
        </p>
        <p className="cons-intro">
          Su respuesta tiene un valor especial para nosotros: creemos que puede aportar más claridad al debate que muchas declaraciones públicas.
        </p>
        <p className="cons-intro">Esta página fue creada exclusivamente para usted. El enlace que recibió es personal y único.</p>
        <p className="cons-intro ultimo">
          El video presenta el ejercicio en apenas dos minutos y medio.{' '}
          {fija
            ? `Su respuesta quedó registrada el ${fecha(guardada)} y ya no se puede modificar.`
            : persona.segunda
              ? 'Debajo encontrará el espacio para responder. Una vez guardada, su respuesta a esta consulta no se podrá modificar.'
              : 'Debajo encontrará el espacio para responder. Podrá revisar o modificar su respuesta cuando lo desee, simplemente regresando a este mismo enlace.'}{' '}
          {vence && `Si no responde, la página se cierra a los ${persona.minutos} minutos y queda registrado que entró y decidió no responder.`}
        </p>

        <div className={`cons-cuerpo${videoDelEjercicio(clave) ? '' : ' sin-video'}`}>
          <Video clave={clave} />

          <div className="cons-form">
            <p className="cons-quien">
              <span>{persona.presentacion || 'Sos elaborador o representás intereses de'}</span>
              <strong>{BIO[persona.biocombustible] || persona.biocombustible}</strong>
            </p>

            {/* cuando la respuesta está fija, este marco deshabilita todo lo de adentro: se lee, no se cambia */}
            <fieldset className="cons-marco" disabled={fija}>
            <fieldset className="cons-bloque">
              <legend>
                <b className="cons-num">1.</b> Sin saber qué régimen le va a tocar, ¿pediría aprobar la ley tal como vino o propondría cambios?
              </legend>
              {POSTURAS.map(([valor, rotulo]) => (
                <label key={valor} className={`cons-opcion${postura === valor ? ' elegida' : ''}`}>
                  <input type="radio" name="postura" checked={postura === valor} onChange={() => tocar(setPostura)(valor)} />
                  <span>{rotulo}</span>
                </label>
              ))}
              {pideMotivos && (
                <div className="cons-sub">
                  <p className="cons-rotulo chico">Motiva su pedido de aprobar la ley sin modificaciones a la media sanción del Senado (puede marcar más de uno):</p>
                  {MOTIVOS.map(([valor, rotulo], i) => {
                    const marcado = motivos.includes(valor);
                    return (
                      <div key={valor} className={`cons-motivo${marcado ? ' elegida' : ''}`}>
                        <label>
                          <input
                            type="checkbox"
                            checked={marcado}
                            onChange={() => tocar(setMotivos)(MOTIVOS.map(([v]) => v).filter((v) => (v === valor ? !marcado : motivos.includes(v))))}
                          />
                          <span>
                            <b>{'abc'[i]}.</b> {rotulo}
                          </span>
                        </label>
                        {marcado && (
                          <div className="cons-hechas">
                            {(RAZONES_HECHAS[valor] || []).map(([r, texto]) => {
                              const lista = tildadas[valor] || [];
                              const tildar = () => tocar(setTildadas)({ ...tildadas, [valor]: RAZONES_HECHAS[valor].map(([v]) => v).filter((v) => (v === r ? !lista.includes(r) : lista.includes(v))) });
                              const [antes, despues] = texto.split('{sector}');
                              return (
                                <div key={r}>
                                  <div className="cons-hecha">
                                    <input type="checkbox" id={`cons-r-${valor}-${r}`} checked={lista.includes(r)} onChange={tildar} />
                                    {despues === undefined ? (
                                      <label htmlFor={`cons-r-${valor}-${r}`}>{texto}</label>
                                    ) : (
                                      <span>
                                        {antes}
                                        <select
                                          className="cons-pct"
                                          aria-label="Sector"
                                          value={sector}
                                          onChange={(e) => {
                                            tocar(setSector)(e.target.value);
                                            if (!lista.includes(r)) tildar();
                                          }}
                                        >
                                          {SECTORES.map((x) => (
                                            <option key={x}>{x}</option>
                                          ))}
                                        </select>
                                        {despues}
                                      </span>
                                    )}
                                  </div>
                                  {r === 'senado_rechaza' && lista.includes(r) && (
                                    <div className="cons-senadores">
                                      <p>
                                        Estos {A_FAVOR.length} senadores votaron a favor el {VOTACION.fecha}. <b>Desmarque a quienes cambiarían de opinión.</b>
                                      </p>
                                      <div className="cons-senadores-lista">
                                        {A_FAVOR.map((x) => (
                                          <label key={x.id} className={senadores.includes(x.id) ? 'cambia' : ''} title={`${x.completo} · ${x.provincia}`}>
                                            <input
                                              type="checkbox"
                                              checked={!senadores.includes(x.id)}
                                              onChange={() => tocar(setSenadores)(senadores.includes(x.id) ? senadores.filter((v) => v !== x.id) : [...senadores, x.id])}
                                            />
                                            <span>{x.nombre}</span>
                                          </label>
                                        ))}
                                      </div>
                                      <p className="cons-senadores-res">
                                        {senadores.length
                                          ? `Su respuesta: ${senadores.length === 1 ? 'el senador' : 'los senadores'} ${senadores.map(nombreSenador).join(', ')} ${senadores.length === 1 ? 'cambiaría y votaría' : 'cambiarían y votarían'} en contra.`
                                          : 'Todavía no desmarcó a ninguno.'}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            <textarea
                              rows={2}
                              maxLength={4000}
                              aria-label={`Sus palabras sobre: ${rotulo}`}
                              placeholder={RAZONES_HECHAS[valor] ? 'Si quiere, agréguelo con sus palabras.' : 'Escríbalo con sus palabras.'}
                              value={razones[valor] || ''}
                              onChange={(e) => tocar(setRazones)({ ...razones, [valor]: e.target.value })}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {pideCambios && (
                <div className="cons-sub">
                  <p className="cons-rotulo chico">¿Qué cambios? Puede elegir más de uno.</p>
                  <Desplegable opciones={CAMBIOS} elegidas={cambios} onChange={tocar(setCambios)} porcentajes={porcentajes} onPorcentaje={tocar(setPorcentajes)} otros={otrosCambios} onOtros={tocar(setOtrosCambios)} vacio="Elegir cambios" />
                </div>
              )}
            </fieldset>

            <div className="cons-bloque">
              <p className="cons-rotulo">
                <b className="cons-num">2.</b> ¿Aceptaría para su biocombustible el régimen A? ¿Y el B?
              </p>
              <div className="cons-ab">
                {[
                  ['A', aceptaA, setAceptaA],
                  ['B', aceptaB, setAceptaB],
                ].map(([letra, valor, poner]) => (
                  <fieldset key={letra} className="cons-regimen">
                    <legend>Régimen {letra}</legend>
                    {SI_NO.map(([v, rotulo]) => (
                      <label key={v} className={`cons-opcion${valor === v ? ' elegida' : ''}`}>
                        <input type="radio" name={`acepta${letra}`} checked={valor === v} onChange={() => tocar(poner)(v)} />
                        <span>{rotulo}</span>
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </div>

            {distinto && (
              <div className="cons-bloque">
                <label className="cons-rotulo" htmlFor="cons-razon">
                  <b className="cons-num">3.</b> Aceptaría uno y no el otro: ¿qué razón justifica la diferencia?
                </label>
                <textarea id="cons-razon" rows={4} maxLength={4000} value={razon} onChange={(e) => tocar(setRazon)(e.target.value)} />
              </div>
            )}

            {!(fija && !texto) && (
              <div className="cons-bloque">
                <label className="cons-rotulo" htmlFor="cons-texto">
                  {fija ? 'Lo que agregó en el espacio libre.' : 'Este espacio es suyo: agregue lo que quiera decir.'}
                </label>
                <textarea id="cons-texto" rows={5} maxLength={4000} value={texto} onChange={(e) => tocar(setTexto)(e.target.value)} />
              </div>
            )}
            </fieldset>

            {fija ? (
              <p className="cons-aviso fija">Su respuesta a esta consulta quedó registrada el {fecha(guardada)} y ya no se puede modificar.</p>
            ) : (
              <>
                {/* Los resultados se publican con nombre (HDO, 1/12/2026): la persona tiene que saberlo antes de guardar */}
                <p className="cons-publica">
                  Su respuesta se publicará con su nombre en la página «Referentes de la industria».
                  {persona.segunda && ' Una vez guardada, no se podrá modificar.'}
                </p>
                <div className="cons-pie">
                  <button type="button" className="cons-guardar" disabled={!postura || guardando || (guardada && !tocada)} onClick={guardar}>
                    {guardando ? 'Guardando...' : guardada ? 'Guardar los cambios' : 'Guardar mi respuesta'}
                  </button>
                  {error && <p className="cons-aviso error">{error}</p>}
                  {!error && guardada && !tocada && <p className="cons-aviso">Su respuesta quedó guardada el {fecha(guardada)}. Puede cambiarla cuando quiera.</p>}
                  {!error && guardada && tocada && <p className="cons-aviso">Hay cambios sin guardar.</p>}
                </div>
              </>
            )}
          </div>
        </div>

        <Accesos accesos={persona.accesos} />

        {/* Texto de HDO (1/12/2026) */}
        <p className="cons-referentes">
          En la página{' '}
          <Link to={persona.referentes || '/referentes-de-la-industria'}>
            <b>«Referentes de la industria»</b>
          </Link>{' '}
          podrá seguir la evolución del ejercicio y conocer sus resultados a medida que se incorporen nuevas
          respuestas.
        </p>
      </div>
    </section>
  );
}

// El video del ejercicio: por YouTube cuando ya está subido; en desarrollo, la copia local
export function Video({ clave, className = 'cons-video', v = videoDelEjercicio(clave), titulo = 'El ejercicio' }) {
  if (!v) return null; // publicado y todavía sin subir a YouTube: la página va sin video
  return v.youtube ? (
    <iframe className={className} src={v.youtube} title={titulo} allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
  ) : (
    <video className={className} controls playsInline preload="metadata" src={v.archivo} />
  );
}

// Regla de HDO: al final de la página, la fecha de cada acceso y los cambios que hizo
function Accesos({ accesos }) {
  if (!accesos?.length) return null;
  return (
    <div className="cons-accesos">
      <h2>Sus accesos a esta página</h2>
      <table>
        <thead>
          <tr>
            <th>N.º</th>
            <th>Fecha y hora</th>
            <th>Qué pasó</th>
            <th>Cambios</th>
          </tr>
        </thead>
        <tbody>
          {accesos.map((a) => (
            <tr key={a.n}>
              <td>{a.n}</td>
              <td>{fecha(a.inicio)}</td>
              <td>{RESULTADO[a.resultado]}</td>
              <td>
                {a.cambios.length
                  ? a.cambios.map((c) => (
                      <div key={c.hora} className="cons-cambio">
                        <span>{new Date(c.hora).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                        <ul>
                          {c.detalle.map((d) => (
                            <li key={d.campo}>{renglon(d)}</li>
                          ))}
                        </ul>
                      </div>
                    ))
                  : '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Una celda que se despliega, con casillas: se puede tildar más de una
function Desplegable({ opciones, elegidas, onChange, porcentajes, onPorcentaje, otros, onOtros, vacio }) {
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState('');
  // otro cambio, escrito por la persona: de a uno por vez
  const agregar = () => {
    const t = nuevo.trim();
    if (!t) return;
    if (!otros.includes(t)) onOtros([...otros, t]);
    setNuevo('');
  };
  const caja = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const afuera = (e) => caja.current && !caja.current.contains(e.target) && setAbierto(false);
    const tecla = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', afuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', afuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  const tildadas = opciones.filter(([v]) => elegidas.includes(v));
  const total = tildadas.length + otros.length;
  const alternar = (valor) => onChange(opciones.map(([v]) => v).filter((v) => (v === valor ? !elegidas.includes(v) : elegidas.includes(v))));
  // el porcentaje se elige dentro de la frase y arranca en 50% (HDO); al elegirlo, el cambio queda tildado
  const elegirPct = (valor, pct) => {
    onPorcentaje({ ...porcentajes, [valor]: Number(pct) });
    if (pct && !elegidas.includes(valor)) alternar(valor);
  };
  const frase = (valor, rotulo) => {
    if (!rotulo.includes('{pct}')) return rotulo;
    const [antes, despues] = rotulo.split('{pct}');
    return (
      <>
        {antes}
        <select className="cons-pct" aria-label="Porcentaje" value={porcentajes[valor] ?? PORCENTAJES[0]} onChange={(e) => elegirPct(valor, e.target.value)}>
          {PORCENTAJES.map((p) => (
            <option key={p} value={p}>
              {p}%
            </option>
          ))}
        </select>
        {despues}
      </>
    );
  };
  return (
    <div className="cons-desp" ref={caja}>
      <button type="button" className={`cons-desp-boton${abierto ? ' abierto' : ''}`} aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        <span>{total ? `${total} ${total === 1 ? 'cambio elegido' : 'cambios elegidos'}` : vacio}</span>
        <i aria-hidden="true" />
      </button>
      {abierto && (
        <div className="cons-desp-panel" role="group" aria-label="Cambios">
          {opciones.map(([valor, rotulo]) => (
            <div key={valor} className="cons-desp-item">
              <input type="checkbox" id={`cons-c-${valor}`} checked={elegidas.includes(valor)} onChange={() => alternar(valor)} />
              {/* con porcentaje no es un label: el clic en la lista de porcentajes no debe tildar ni destildar */}
              {rotulo.includes('{pct}') ? <span>{frase(valor, rotulo)}</span> : <label htmlFor={`cons-c-${valor}`}>{rotulo}</label>}
            </div>
          ))}
          <div className="cons-desp-otro">
            <label htmlFor="cons-otro">Otro cambio (de a uno por vez):</label>
            <div>
              <input
                id="cons-otro"
                type="text"
                maxLength={400}
                value={nuevo}
                placeholder="Escriba el cambio y toque Agregar"
                onChange={(e) => setNuevo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  agregar();
                }}
              />
              <button type="button" onClick={agregar} disabled={!nuevo.trim() || otros.length >= 12}>
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}
      {total > 0 && (
        <ul className="cons-desp-lista">
          {tildadas.map(([valor]) => (
            <li key={valor}>{cambioEscrito({ clave: valor, pct: porcentajes[valor] })}</li>
          ))}
          {otros.map((t) => (
            <li key={t} className="propio">
              {t}{' '}
              <button type="button" aria-label={`Quitar: ${t}`} title="Quitar" onClick={() => onOtros(otros.filter((x) => x !== t))}>
                quitar
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
