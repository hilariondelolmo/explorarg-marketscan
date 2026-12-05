import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import SectionNav from '../components/SectionNav.jsx';
import { SENADORES } from '../data/mapa-recinto.js';
import { CAMBIOS, MOTIVOS, RAZONES_HECHAS, Video } from './Consulta.jsx';
import { videoDelEjercicio, videoPublicoDeLaSegunda } from '../lib/consulta.js';
import { PREGUNTAS2, elegida } from '../lib/consulta2.js';
import './Page.css';
import './Referentes.css';

// «Referentes de la industria» (/referentes-de-la-industria; HDO, 1/12/2026): los resultados de la consulta «El ejercicio».
// Decisiones de HDO: se publican **con nombres**, y hasta no tener un mínimo de 15 respuestas la página solo dice que
// se están procesando. Desde el 1/12/2026 la puede ver cualquiera (antes, solo suscriptores) y está en el menú.
// `?vista=...` la muestra armada con personas inventadas (modo de prueba).
// Los textos son un borrador: los define HDO.
// Desde el 4/12/2026 «Referentes» es una sección con dos páginas (HDO): «Resultado Ejercicio I» (la primera consulta, lo que
// ya se veía) y «Resultado Ley obliga y prohíbe» (la segunda, «La ley obliga a un corte, pero prohíbe que se cumpla»).
// La segunda muestra "lo mismo que estaba antes en Referentes cuando aún no se publicaba": Procesando respuestas. Sus
// resultados siguen "primero en un enlace privado, como antes": en esa misma página, con `?segunda=<clave al azar>`,
// hasta que HDO los publique (una llave de paso en la configuración: scripts/consulta_segunda.mjs --publicar-resultados).
// «Insertar en tu página» (HDO, 4/12/2026, para los medios): cada consulta tiene una versión hecha para mostrarse dentro
// de otra página (/insertar/referentes/<consulta>, `Insertado`) y la sub-barra da el código para pegar.

const BIO = { biodiesel: 'Biodiésel', bioetanol: 'Bioetanol' };
const CUADRANTES = [
  ['si_si', 'Aceptaría los dos', 'Le da lo mismo cuál le toque.'],
  ['si_no', 'Aceptaría el A, no el B', 'Trata distinto: tiene que justificar por qué.'],
  ['no_si', 'Aceptaría el B, no el A', 'Trata distinto: tiene que justificar por qué.'],
  ['no_no', 'No aceptaría ninguno', 'Ninguno de los dos regímenes le sirve.'],
];
const fechaLarga = (iso) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
const iniciales = (nombre) =>
  nombre
    .split(/\s+/)
    .filter((p) => /^[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/.test(p))
    .slice(0, 2)
    .map((p) => (/^\d/.test(p) ? p : p[0].toUpperCase()))
    .join('');
const cambioEscrito = (p, c) => CAMBIOS.find(([v]) => v === c)[1].replace('{pct}', `${p.porcentajes?.[c] ?? 50}%`);
const cambioCorto = (c) => CAMBIOS.find(([v]) => v === c)[1].replace('el {pct}', 'un porcentaje');

const BASE = '/referentes-de-la-industria';
// Los rótulos de las pestañas son de HDO (4/12/2026)
const SECCIONES = [
  { id: 'ejercicio', label: 'Resultado Ejercicio I', root: true },
  { id: 'ley-obliga-y-prohibe', label: 'Resultado Ley obliga y prohíbe' },
];
const SEGUNDA = SECCIONES[1];

export default function Referentes() {
  const { seccion } = useParams();
  const [parametros] = useSearchParams();
  const [insertar, setInsertar] = useState(false); // el recuadro con el código para llevarse las respuestas a otra página
  const clave = parametros.get('segunda');
  // el enlace privado que ya se repartió apuntaba a la entrada de Referentes: sigue andando y cae en la pestaña de la segunda
  if (!seccion && clave) return <Navigate to={`${BASE}/${SEGUNDA.id}?${parametros}`} replace />;
  if (seccion && seccion !== SEGUNDA.id) return <Navigate to={BASE} replace />;
  return (
    <>
      <SectionNav
        sections={SECCIONES}
        basePath={BASE}
        accion={{ label: 'Insertar en tu página', icono: '</>', title: 'El código para mostrar estas respuestas en otra página', onClick: () => setInsertar((v) => !v) }}
      />
      {insertar && <Insertar cual={seccion || SECCIONES[0].id} cerrar={() => setInsertar(false)} />}
      {seccion ? <ResultadosSegunda clave={clave} demo={Boolean(parametros.get('demo'))} /> : <Primera />}
    </>
  );
}

// Los resultados de la primera consulta, «El ejercicio»: lo que ve cualquiera
function Primera() {
  const [parametros] = useSearchParams();
  // ?vista=<lo que sea>: el modo de prueba, con personas inventadas (los enlaces de prueba ya repartidos siguen andando)
  // ?estado=<clave al azar>: el estado actual del ejercicio, sin esperar el mínimo y con el seguimiento (solo por enlace)
  const estado = parametros.get('estado');
  const prueba = Boolean(parametros.get('vista')) && !estado;
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const hayVideo = Boolean(videoDelEjercicio());

  // que los buscadores no la listen
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/consulta?resumen=1${estado ? `&estado=${encodeURIComponent(estado)}` : prueba ? '&demo=1' : ''}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => vivo && setDatos(d))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [prueba, estado]);

  if (!datos || datos.estado === 'procesando') {
    return (
      <section className="page-section ref">
        <div className="container">
          <div className={`ref-hero espera${hayVideo ? ' con-video' : ''}`}>
            {hayVideo && <Video className="ref-video" />}
            <p className="ref-kicker">El ejercicio</p>
            <h1>Referentes de la industria</h1>
            {error ? (
              <p className="ref-bajada">Los resultados todavía no están disponibles.</p>
            ) : !datos ? (
              <p className="ref-bajada">Cargando...</p>
            ) : (
              <>
                <p className="ref-procesando">
                  <i aria-hidden="true" />
                  Procesando respuestas
                </p>
                <p className="ref-bajada">
                  Les propusimos un ejercicio a {datos.invitados} referentes del sector de los biocombustibles. Las respuestas están llegando: los resultados
                  se publican acá, con nombre y apellido, cuando haya un número suficiente.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  const ps = datos.personas;
  const n = ps.length;
  const callaron = datos.no_respondieron.length;
  const sin = ps.filter((p) => p.postura === 'sin_cambios');
  const conC = ps.filter((p) => p.postura === 'con_cambios');
  const ab = (p) => (p.aceptaA && p.aceptaB ? `${p.aceptaA}_${p.aceptaB}` : null);
  const cambios = CAMBIOS.map(([c]) => ({ c, quienes: conC.filter((p) => p.cambios?.includes(c)) })).sort((a, b) => b.quienes.length - a.quienes.length);
  const conMotivo = MOTIVOS.map(([m, rotulo]) => ({ m, rotulo, quienes: sin.filter((p) => p.motivos?.includes(m)) })).filter((x) => x.quienes.length);
  const pct = (x) => `${(x / datos.invitados) * 100}%`;

  return (
    <section className="page-section ref">
      <div className="container">
        <div className={`ref-hero${hayVideo ? ' con-video' : ''}`}>
          {hayVideo && <Video className="ref-video" />}
          <p className="ref-kicker">El ejercicio</p>
          <h1>Referentes de la industria</h1>
          <p className="ref-bajada">
            Les propusimos a {datos.invitados} referentes de los biocombustibles mirar la ley que vino del Senado sin saber qué régimen le toca a cada
            biocombustible. Esto es lo que contestó cada uno.
          </p>
          <div className="ref-cifras">
            <div>
              <strong>{n}</strong>
              <span>respondieron</span>
            </div>
            <div className="callo">
              <strong>{callaron}</strong>
              <span>entraron y decidieron no responder</span>
            </div>
            <div className="falta">
              <strong>{datos.sin_abrir}</strong>
              <span>todavía no abrieron su página</span>
            </div>
          </div>
          <div className="ref-tira" role="img" aria-label={`De ${datos.invitados} invitados: ${n} respondieron, ${callaron} entraron y no respondieron, ${datos.sin_abrir} no abrieron su página`}>
            <i className="si" style={{ width: pct(n) }} />
            <i className="callo" style={{ width: pct(callaron) }} />
          </div>
          {datos.en_vivo && (
            <p className="ref-cartel">
              Estado actual del ejercicio: esta vista es privada y se abre solo con este enlace. La página pública va a mostrar los resultados recién con{' '}
              {datos.minimo} respuestas; hasta entonces dice «Procesando respuestas».
            </p>
          )}
          {datos.de_ejemplo && <p className="ref-cartel">Modo de prueba: las personas y las respuestas son inventadas, para ver cómo queda la página.</p>}
          {datos.de_prueba && <p className="ref-cartel">Vista con las respuestas de prueba: todavía no se envió ninguna invitación.</p>}
        </div>

        {datos.en_vivo && <Seguimiento filas={datos.seguimiento} />}

        <p className="ref-leyenda">
          <span className="ref-punto biodiesel" /> Biodiésel <span className="ref-punto bioetanol" /> Bioetanol
          <small>Cada círculo agrupa a quienes elaboran ese biocombustible o representan sus intereses. Tocá un círculo para ver los nombres.</small>
        </p>

        <Seccion n="1" titulo="Sin saber qué régimen le va a tocar, ¿pediría aprobar la ley tal como vino o propondría cambios?">
          <div className="ref-duelo">
            <Panel titulo="Pediría aprobarla tal como vino" personas={sin} total={n} />
            <Panel titulo="Propondría cambios" personas={conC} total={n} fuerte />
          </div>
        </Seccion>

        {conC.length > 0 && (
          <Seccion titulo="Los cambios que piden" nota="Cada persona pudo elegir más de uno.">
            <div className="ref-ranking">
              {cambios.map(({ c, quienes }) => (
                <div key={c} className="ref-fila">
                  <strong>{quienes.length}</strong>
                  <div>
                    <p>{cambioCorto(c)}</p>
                    <span className="ref-pista">
                      <i style={{ width: `${(quienes.length / Math.max(conC.length, 1)) * 100}%` }} />
                    </span>
                    <Caras personas={quienes} />
                  </div>
                </div>
              ))}
            </div>
          </Seccion>
        )}

        {conMotivo.length > 0 && (
          <Seccion titulo="Por qué pedirían aprobarla sin cambios" nota="Se les preguntó a quienes son de biodiésel y pedirían aprobarla tal como vino.">
            <div className="ref-motivos">
              {conMotivo.map(({ m, rotulo, quienes }) => (
                <div key={m} className="ref-motivo">
                  <h3>
                    «{rotulo.replace(/\.$/, '')}» <b>{quienes.length}</b>
                  </h3>
                  <Caras personas={quienes} />
                  <ul>
                    {(RAZONES_HECHAS[m] || [])
                      .map(([r, texto]) => [texto.replace('{sector} ', ''), quienes.filter((p) => p.tildadas?.[m]?.includes(r)).length])
                      .filter(([, k]) => k)
                      .sort((a, b) => b[1] - a[1])
                      .map(([texto, k]) => (
                        <li key={texto}>
                          <b>{k}</b> {texto}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </Seccion>
        )}

        <Seccion n="2" titulo="¿Aceptaría para su biocombustible el régimen A? ¿Y el B?">
          <div className="ref-matriz">
            {CUADRANTES.map(([clave, titulo, lectura]) => {
              const quienes = ps.filter((p) => ab(p) === clave);
              return (
                <div key={clave} className={`ref-cuadrante ${clave === 'si_no' || clave === 'no_si' ? 'distinto' : ''}`}>
                  <h3>
                    {titulo} <b>{quienes.length}</b>
                  </h3>
                  <p>{lectura}</p>
                  <Caras personas={quienes} grande />
                </div>
              );
            })}
          </div>
        </Seccion>

        {callaron > 0 && (
          <Seccion titulo="Entraron y decidieron no responder" nota="Abrieron su página, pasó el plazo y no dejaron una respuesta.">
            <Caras personas={datos.no_respondieron} grande apagado />
          </Seccion>
        )}

        {n > 0 && <Seccion titulo="Respuesta por respuesta" nota="Tocá un nombre para ver todo lo que contestó.">
          <div className="ref-detalle">
            {[...ps].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => (
              <details key={p.nombre}>
                <summary>
                  <Cara p={p} />
                  <span>{p.nombre}</span>
                  <em>{p.postura === 'sin_cambios' ? 'Tal como vino' : 'Con cambios'}</em>
                </summary>
                <Ficha p={p} />
              </details>
            ))}
          </div>
        </Seccion>}

        <p className="ref-pie">Actualizado el {fechaLarga(datos.actualizado)}.</p>
      </div>
    </section>
  );
}

const SITUACIONES = {
  respondio: 'Respondió',
  abierto: 'Tiene la página abierta',
  no_respondio: 'Entró y no respondió',
  sin_abrir: 'No abrió su página',
};
const ORDEN = ['respondio', 'abierto', 'no_respondio', 'sin_abrir'];
const fechaCorta = (iso) => (iso ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '-');

// Solo en el estado actual: los invitados uno por uno, con lo que hizo cada uno hasta ahora
function Seguimiento({ filas, rotulos = SITUACIONES, nota = 'Qué hizo hasta ahora cada invitado con su enlace. Tocá una situación para ver solo esas personas.' }) {
  const [filtro, setFiltro] = useState('todos');
  const cuantos = (s) => filas.filter((f) => f.situacion === s).length;
  const lista = filas
    .filter((f) => filtro === 'todos' || f.situacion === filtro)
    .sort((a, b) => ORDEN.indexOf(a.situacion) - ORDEN.indexOf(b.situacion) || (b.ultimo || '').localeCompare(a.ultimo || '') || a.nombre.localeCompare(b.nombre, 'es'));
  return (
    <Seccion titulo="Seguimiento, persona por persona" nota={nota}>
      <div className="ref-filtros">
        {['todos', ...ORDEN].map((s) => (
          <button key={s} type="button" className={filtro === s ? 'activo' : ''} onClick={() => setFiltro(s)}>
            {s === 'todos' ? 'Todos' : rotulos[s]} <b>{s === 'todos' ? filas.length : cuantos(s)}</b>
          </button>
        ))}
      </div>
      <div className="ref-tabla">
        <table>
          <thead>
            <tr>
              <th>Persona</th>
              <th>Situación</th>
              <th>Veces que entró</th>
              <th>Primer acceso</th>
              <th>Último acceso</th>
              <th>Respondió</th>
              <th>Cambios después</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((f) => (
              <tr key={f.nombre} className={f.situacion}>
                <td>
                  <span className={`ref-punto ${f.biocombustible}`} /> {f.nombre}
                </td>
                <td>
                  <em>{rotulos[f.situacion]}</em>
                </td>
                <td>{f.accesos || '-'}</td>
                <td>{fechaCorta(f.primero)}</td>
                <td>{fechaCorta(f.ultimo)}</td>
                <td>{fechaCorta(f.respondio)}</td>
                <td>{f.cambios || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Seccion>
  );
}

function Seccion({ n, titulo, nota, children }) {
  return (
    <div className="ref-seccion">
      <h2>
        {n && <b>{n}</b>}
        {titulo}
      </h2>
      {nota && <p className="ref-nota">{nota}</p>}
      {children}
    </div>
  );
}

function Cara({ p }) {
  return (
    <span className={`ref-cara ${p.biocombustible}`} title={`${p.nombre} · ${BIO[p.biocombustible]}`}>
      {iniciales(p.nombre)}
    </span>
  );
}

// HDO, 1/12/2026: no listar a cada referente: una pelotita por biocombustible con la cantidad, y el que quiera
// hace clic y se despliegan los nombres.
function Caras({ personas, grande, apagado }) {
  const [abierto, setAbierto] = useState(null);
  if (!personas.length) return <p className="ref-vacio">Nadie.</p>;
  const grupos = Object.keys(BIO)
    .map((bio) => ({ bio, quienes: personas.filter((p) => p.biocombustible === bio).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')) }))
    .filter((g) => g.quienes.length);
  const mayor = Math.max(...grupos.map((g) => g.quienes.length));
  const [min, max] = grande ? [52, 96] : [36, 36];
  const lado = (k) => Math.round(min + (max - min) * Math.sqrt(k / mayor));
  const elegido = grupos.find((g) => g.bio === abierto);
  return (
    <div className={`ref-grupos${grande ? ' grande' : ''}${apagado ? ' apagado' : ''}`}>
      <div className="ref-pelotas">
        {grupos.map((g) => (
          <button
            key={g.bio}
            type="button"
            className={`ref-pelota ${g.bio}${abierto === g.bio ? ' abierta' : ''}`}
            aria-expanded={abierto === g.bio}
            title={`${BIO[g.bio]}: ${g.quienes.length}. Clic para ver los nombres.`}
            onClick={() => setAbierto(abierto === g.bio ? null : g.bio)}
          >
            <i style={{ width: lado(g.quienes.length), height: lado(g.quienes.length), fontSize: grande ? `${lado(g.quienes.length) * 0.42}px` : undefined }}>
              {g.quienes.length}
            </i>
            <span>{BIO[g.bio]}</span>
          </button>
        ))}
      </div>
      {elegido && (
        <ul className={`ref-nombres ${elegido.bio}`}>
          {elegido.quienes.map((p) => (
            <li key={p.nombre}>{p.nombre}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Panel({ titulo, personas, total, fuerte }) {
  return (
    <div className={`ref-panel${fuerte ? ' fuerte' : ''}`}>
      <div className="ref-panel-cab">
        <strong>{personas.length}</strong>
        <div>
          <h3>{titulo}</h3>
          <small>{total ? Math.round((personas.length / total) * 100) : 0}% de quienes respondieron</small>
        </div>
      </div>
      <Caras personas={personas} grande />
    </div>
  );
}

function Ficha({ p }) {
  const si = (v) => (v === 'si' ? 'Sí' : v === 'no' ? 'No' : 'No contestó');
  return (
    <dl className="ref-ficha">
      <dt>Elabora o representa</dt>
      <dd>{BIO[p.biocombustible]}</dd>
      <dt>Pregunta 1</dt>
      <dd>{p.postura === 'sin_cambios' ? 'Pediría aprobarla tal como vino.' : 'Propondría cambios.'}</dd>
      {(p.cambios?.length > 0 || p.otrosCambios?.length > 0) && (
        <>
          <dt>Cambios que pide</dt>
          <dd>
            <ul>
              {(p.cambios || []).map((c) => (
                <li key={c}>{cambioEscrito(p, c)}</li>
              ))}
              {(p.otrosCambios || []).map((t) => (
                <li key={t}>
                  <q>{t}</q>
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}
      {p.motivos?.length > 0 && (
        <>
          <dt>Por qué sin cambios</dt>
          <dd>
            <ul>
              {p.motivos.map((m) => (
                <li key={m}>
                  {MOTIVOS.find(([v]) => v === m)[1]}{' '}
                  {(p.tildadas?.[m] || []).map((r) => RAZONES_HECHAS[m].find(([v]) => v === r)[1].replace('{sector}', p.sector || '')).join(' ')}
                  {p.razones?.[m] && <q>{p.razones[m]}</q>}
                </li>
              ))}
            </ul>
            {p.senadores?.length > 0 && (
              <p>Senadores que, según dice, cambiarían y votarían en contra: {p.senadores.map((id) => SENADORES.find((x) => x.id === id)?.nombre || id).join(', ')}.</p>
            )}
          </dd>
        </>
      )}
      <dt>Pregunta 2</dt>
      <dd>
        Régimen A: {si(p.aceptaA)}. Régimen B: {si(p.aceptaB)}.
      </dd>
      {p.razon && (
        <>
          <dt>Por qué uno sí y el otro no</dt>
          <dd>
            <q>{p.razon}</q>
          </dd>
        </>
      )}
      {p.texto && (
        <>
          <dt>Lo que agregó</dt>
          <dd>
            <q>{p.texto}</q>
          </dd>
        </>
      )}
    </dl>
  );
}

// ---------------------------------------------------------------- la segunda consulta, por el enlace privado
const SITUACIONES_2 = {
  respondio: 'Respondió',
  abierto: 'Tiene la página abierta',
  no_respondio: 'Entró y no respondió',
  sin_abrir: 'No entró desde que se abrió',
};
// Cómo se titula cada pregunta en los resultados cuando el enunciado cambia según la persona, y la aclaración de a quién se le preguntó
const TITULO_2 = { solucion: '¿Cuál es la solución?' };
const NOTA_2 = {
  solucion: 'Se les preguntó a quienes dijeron que lo tuvieron en cuenta o que no lo habían advertido. Pudieron marcar más de una.',
  quien: 'Se les preguntó a quienes respondieron que ese volumen queda dentro de la negociación libre.',
};
const EFECTO_CORTO = { si: 'Lo tuvo en cuenta', no: 'No lo había advertido', no_coincide: 'No coincide con la cuenta' };
const rotuloDe = (preg, v) => preg.opciones.find(([x]) => x === v)?.[1] || v;
const pregunta2 = (id) => PREGUNTAS2.find((p) => p.id === id);

function ResultadosSegunda({ clave, demo }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const video = videoPublicoDeLaSegunda(); // el corto con el cierre para el público, no el de la página personal

  // que los buscadores no la listen
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/consulta?resumen=2${clave ? `&segunda=${encodeURIComponent(clave)}` : ''}${demo ? '&demo=1' : ''}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => vivo && setDatos(d))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [clave, demo]);

  // Sin la clave del enlace privado: lo mismo que mostraba Referentes antes de publicarse la primera (HDO, 4/12/2026)
  if (!datos || datos.estado === 'procesando') {
    return (
      <section className="page-section ref">
        <div className="container">
          <div className={`ref-hero espera${video ? ' con-video' : ''}`}>
            {video && <Video className="ref-video" v={video} titulo="La ley obliga a un corte, pero prohíbe que se cumpla" />}
            <p className="ref-kicker">Segunda consulta</p>
            <h1>La ley obliga a un corte, pero prohíbe que se cumpla</h1>
            {error ? (
              <p className="ref-bajada">Los resultados todavía no están disponibles.</p>
            ) : !datos ? (
              <p className="ref-bajada">Cargando...</p>
            ) : (
              <>
                <p className="ref-procesando">
                  <i aria-hidden="true" />
                  Procesando respuestas
                </p>
                <p className="ref-bajada">
                  Les hicimos una segunda consulta a {datos.invitados} referentes del sector de los biocombustibles. Las respuestas están llegando: los
                  resultados se publican acá, con nombre y apellido, cuando haya un número suficiente.
                </p>
              </>
            )}
          </div>
        </div>
      </section>
    );
  }

  const ps = datos.personas;
  const n = ps.length;
  const callaron = datos.no_respondieron.length;
  const pct = (x) => `${(x / datos.invitados) * 100}%`;

  return (
    <section className="page-section ref">
      <div className="container">
        <div className={`ref-hero${video ? ' con-video' : ''}`}>
          {video && <Video className="ref-video" v={video} titulo="La ley obliga a un corte, pero prohíbe que se cumpla" />}
          <p className="ref-kicker">Segunda consulta</p>
          <h1>La ley obliga a un corte, pero prohíbe que se cumpla</h1>
          <p className="ref-bajada">
            Les mostramos a {datos.invitados} referentes de los biocombustibles lo que las empresas no integradas no van a poder ofrecer del volumen que la
            ley les reserva, y les preguntamos si lo tuvieron en cuenta y cuál es la solución. Esto es lo que contestó cada uno.
          </p>
          <div className="ref-cifras">
            <div>
              <strong>{n}</strong>
              <span>respondieron</span>
            </div>
            <div className="callo">
              <strong>{callaron}</strong>
              <span>entraron y no respondieron</span>
            </div>
            <div className="falta">
              <strong>{datos.sin_abrir}</strong>
              <span>todavía no entraron desde que se abrió</span>
            </div>
          </div>
          <div className="ref-tira" role="img" aria-label={`De ${datos.invitados} invitados: ${n} respondieron, ${callaron} entraron y no respondieron, ${datos.sin_abrir} no entraron`}>
            <i className="si" style={{ width: pct(n) }} />
            <i className="callo" style={{ width: pct(callaron) }} />
          </div>
          {datos.privada && (
            <p className="ref-cartel">
              Vista privada: se abre solo con este enlace y suma el seguimiento persona por persona.{' '}
              {datos.publicada ? 'Las respuestas ya están publicadas en esta página.' : 'Al público, esta página le dice «Procesando respuestas».'}
              {datos.desde && ` La consulta está abierta para todos desde el ${fechaLarga(datos.desde)}.`}
            </p>
          )}
          {datos.de_ejemplo && <p className="ref-cartel">Modo de prueba: las personas y las respuestas son inventadas, para ver cómo queda la página.</p>}
          {datos.de_prueba && <p className="ref-cartel">Vista con las respuestas de prueba.</p>}
        </div>

        {/* el seguimiento persona por persona viaja solo con la clave del enlace privado */}
        {datos.seguimiento && (
          <Seguimiento
            filas={datos.seguimiento}
            rotulos={SITUACIONES_2}
            nota="Qué hizo cada invitado con su enlace desde que se abrió la segunda consulta. Tocá una situación para ver solo esas personas."
          />
        )}

        <p className="ref-leyenda">
          <span className="ref-punto biodiesel" /> Biodiésel <span className="ref-punto bioetanol" /> Bioetanol
          <small>Cada círculo agrupa a quienes elaboran ese biocombustible o representan sus intereses. Tocá un círculo para ver los nombres.</small>
        </p>

        <Preguntas2 ps={ps} />

        <Cruce2 ps={ps} />

        {callaron > 0 && (
          <Seccion titulo="Entraron y no respondieron" nota="Abrieron su página con la segunda consulta ya disponible y no dejaron una respuesta.">
            <Caras personas={datos.no_respondieron} grande apagado />
          </Seccion>
        )}

        {n > 0 && (
          <Seccion titulo="Respuesta por respuesta" nota="Tocá un nombre para ver todo lo que contestó.">
            <div className="ref-detalle">
              {[...ps]
                .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
                .map((p) => (
                  <details key={p.nombre}>
                    <summary>
                      <Cara p={p} />
                      <span>{p.nombre}</span>
                      <em>{EFECTO_CORTO[p.r.efecto] || ''}</em>
                    </summary>
                    <dl className="ref-ficha">
                      <dt>Elabora o representa</dt>
                      <dd>{BIO[p.biocombustible]}</dd>
                      {PREGUNTAS2.filter((preg) => (preg.varias ? p.r[preg.id]?.length : p.r[preg.id])).map((preg) => (
                        <FichaPregunta key={preg.id} preg={preg} p={p} />
                      ))}
                      {p.texto && (
                        <>
                          <dt>Lo que agregó</dt>
                          <dd>
                            <q>{p.texto}</q>
                          </dd>
                        </>
                      )}
                      <dt>Respondió</dt>
                      <dd>{fechaLarga(p.primera)}</dd>
                    </dl>
                  </details>
                ))}
            </div>
          </Seccion>
        )}

        <p className="ref-pie">Actualizado el {fechaLarga(datos.actualizado)}.</p>
      </div>
    </section>
  );
}

// Cada pregunta de la segunda consulta: cuántos eligieron cada opción, quiénes (en las burbujas) y lo que escribieron
// (con `resumen`, sin lo escrito: es lo que va en el recuadro para insertar en otra página)
function Preguntas2({ ps, resumen = false }) {
  const n = ps.length;
  return (
    <>
      {PREGUNTAS2.map((preg, i) => {
        const contestaron = ps.filter((p) => (preg.varias ? p.r[preg.id]?.length : p.r[preg.id]));
        const opciones = preg.opciones.map(([v, rotulo, pide]) => ({ v, rotulo, pide, quienes: ps.filter((p) => elegida(preg, p.r, v)) }));
        if (preg.varias) opciones.sort((a, b) => b.quienes.length - a.quienes.length);
        return (
          <Seccion key={preg.id} n={String(i + 1)} titulo={TITULO_2[preg.id] || preg.texto} nota={`${NOTA_2[preg.id] ? `${NOTA_2[preg.id]} ` : ''}Contestaron ${contestaron.length} de ${n}.`}>
            <div className="ref-ranking">
              {opciones.map(({ v, rotulo, pide, quienes }) => {
                const escritos = pide && !resumen ? quienes.filter((p) => p.textos?.[`${preg.id}.${v}`]) : [];
                return (
                  <div key={v} className="ref-fila">
                    <strong>{quienes.length}</strong>
                    <div>
                      <p>{rotulo}</p>
                      <span className="ref-pista">
                        <i style={{ width: `${(quienes.length / Math.max(contestaron.length, 1)) * 100}%` }} />
                      </span>
                      <Caras personas={quienes} />
                      {escritos.length > 0 && (
                        <ul className="ref-escritos">
                          {escritos.map((p) => (
                            <li key={p.nombre}>
                              <b>{p.nombre}:</b> <q>{p.textos[`${preg.id}.${v}`]}</q>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Seccion>
        );
      })}
    </>
  );
}

// El cruce que le interesa a HDO: qué solución da cada uno según el dictamen que apoya
function Cruce2({ ps }) {
  const solucion = pregunta2('solucion');
  const dictamen = pregunta2('dictamen');
  const columnas = [...dictamen.opciones.map(([v, r]) => [v, r.split(':')[0].replace(/\.$/, '')]), [undefined, 'No dijo cuál apoya']]
    .map(([v, r]) => ({ v, r, quienes: ps.filter((p) => p.r.dictamen === v) }))
    .filter((c) => c.quienes.length);
  if (!columnas.length) return null;
  return (
    <>
      <Seccion titulo="La solución, según el dictamen que apoya" nota="Cuántas personas eligieron cada solución, separadas por el dictamen que dijeron apoyar. Pasá el cursor por un número para ver los nombres.">
        <div className="ref-tabla ref-cruce">
          <table>
            <thead>
              <tr>
                <th>Solución</th>
                {columnas.map((c) => (
                  <th key={String(c.v)}>
                    {c.r} <b>{c.quienes.length}</b>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {solucion.opciones.map(([v, rotulo]) => (
                <tr key={v}>
                  <td>{rotulo}</td>
                  {columnas.map((c) => {
                    const quienes = c.quienes.filter((p) => elegida(solucion, p.r, v));
                    return (
                      <td key={String(c.v)} className={quienes.length ? 'hay' : ''} title={quienes.map((p) => p.nombre).join(', ')}>
                        {quienes.length || '-'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccion>
    </>
  );
}

// En la ficha de una persona: lo que eligió en una pregunta y, si escribió algo en esa opción, sus palabras
function FichaPregunta({ preg, p }) {
  const valores = preg.varias ? p.r[preg.id] : [p.r[preg.id]];
  return (
    <>
      <dt>{preg.corto}</dt>
      <dd>
        <ul>
          {valores.map((v) => (
            <li key={v}>
              {rotuloDe(preg, v)}
              {p.textos?.[`${preg.id}.${v}`] && <q>{p.textos[`${preg.id}.${v}`]}</q>}
            </li>
          ))}
        </ul>
      </dd>
    </>
  );
}

// ---------------------------------------------------------------- para llevarse las respuestas a otra página (medios)
// HDO, 4/12/2026: que las respuestas se puedan consultar en explorarg.com y que un medio también las pueda tener en su página.
// Cada consulta tiene una versión para insertar: el resumen, sin el menú ni el pie del sitio, con la fuente a la vista y el
// enlace a la página completa. Lo que se ve ahí es lo mismo que en el sitio, al día: no es una copia.
const SITIO = 'https://www.explorarg.com';
const INSERTABLES = {
  ejercicio: { resumen: '1', kicker: 'El ejercicio', titulo: 'Referentes de la industria', ruta: BASE },
  [SEGUNDA.id]: { resumen: '2', kicker: 'Consulta a los referentes', titulo: 'La ley obliga a un corte, pero prohíbe que se cumpla', ruta: `${BASE}/${SEGUNDA.id}` },
};

// El recuadro con el código para pegar. El alto fijo anda en cualquier sitio; con el ajuste automático, el recuadro
// insertado le avisa su alto a la página que lo contiene (hace falta que ese sitio acepte scripts).
function Insertar({ cual, cerrar }) {
  const [auto, setAuto] = useState(false);
  const [copiado, setCopiado] = useState('');
  const que = INSERTABLES[cual];
  const marco = `<iframe id="explorarg-${cual}" src="${SITIO}/insertar/referentes/${cual}" title="${que.titulo} - explorarg.com" width="100%" height="900" style="border:0;max-width:100%" loading="lazy"></iframe>`;
  const ajuste = `<script>window.addEventListener("message",function(e){if(e.origin==="${SITIO}"&&e.data&&e.data.explorarg==="alto"&&e.data.cual==="${cual}"){document.getElementById("explorarg-${cual}").style.height=e.data.alto+"px"}});</` + 'script>';
  const codigo = auto ? `${marco}\n${ajuste}` : marco;
  const enlace = `${SITIO}${que.ruta}`;
  const copiar = async (texto, cosa) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(cosa);
    } catch {
      setCopiado(`${cosa}-a-mano`); // el navegador no dejó copiar: queda seleccionado para copiarlo a mano
    }
    setTimeout(() => setCopiado(''), 2600);
  };
  return (
    <div className="ref">
      <div className="container">
        <div className="ref-insertar">
          <div className="ref-insertar-cab">
            <h2>Insertar en tu página</h2>
            <button type="button" className="ref-insertar-cerrar" onClick={cerrar} aria-label="Cerrar">
              ×
            </button>
          </div>
          <p>
            Copiá este código y pegalo en tu nota, donde quieras que aparezcan las respuestas de «{que.titulo}». Muestra siempre lo mismo que explorarg.com:
            cuando llega una respuesta nueva, se actualiza solo.
          </p>
          <textarea readOnly rows={auto ? 6 : 3} value={codigo} aria-label="Código para insertar" onFocus={(e) => e.target.select()} />
          <div className="ref-insertar-fila">
            <button type="button" className="ref-insertar-copiar" onClick={() => copiar(codigo, 'codigo')}>
              {copiado === 'codigo' ? 'Código copiado' : copiado === 'codigo-a-mano' ? 'Seleccionalo y copialo a mano' : 'Copiar el código'}
            </button>
            <label>
              <input type="checkbox" checked={auto} onChange={() => setAuto(!auto)} /> Que el alto se ajuste solo (tu sitio tiene que aceptar scripts)
            </label>
            <a href={`/insertar/referentes/${cual}`} target="_blank" rel="noopener noreferrer">
              Ver cómo queda
            </a>
          </div>
          <p className="ref-insertar-nota">
            ¿Tu sistema no deja pegar código? Usá el enlace: <code>{enlace}</code>{' '}
            <button type="button" onClick={() => copiar(enlace, 'enlace')}>
              {copiado === 'enlace' ? 'Enlace copiado' : 'Copiar el enlace'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

// La versión para insertar (/insertar/referentes/<consulta>): sin menú ni pie (App.jsx los saca en /insertar/)
export function Insertado() {
  const { cual } = useParams();
  const [parametros] = useSearchParams();
  const que = INSERTABLES[cual];
  // para ver cómo queda antes de que haya respuestas publicadas: ?demo=1 (personas inventadas; en la segunda, con la clave privada)
  const extra = `${parametros.get('segunda') ? `&segunda=${encodeURIComponent(parametros.get('segunda'))}` : ''}${parametros.get('demo') ? '&demo=1' : ''}`;
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(false);
  const caja = useRef(null);

  // Dentro de otra página va siempre en tema claro, y los buscadores no la listan: el original es la página del sitio
  useEffect(() => {
    const previo = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = 'light';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.documentElement.dataset.theme = previo;
      meta.remove();
    };
  }, []);

  useEffect(() => {
    if (!que) return undefined;
    let vivo = true;
    fetch(`/api/consulta?resumen=${que.resumen}${extra}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => vivo && setDatos(d))
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [que, extra]);

  // Le avisa su alto a la página que la contiene, para que el marco se pueda ajustar solo (el código con ajuste lo escucha)
  useEffect(() => {
    if (window.parent === window || typeof ResizeObserver === 'undefined') return undefined;
    // se mide el recuadro y no el documento: el documento nunca baja del alto del marco, y un recuadro corto
    // («Procesando respuestas») dejaba un hueco debajo
    const avisar = () => caja.current && window.parent.postMessage({ explorarg: 'alto', cual, alto: Math.ceil(caja.current.getBoundingClientRect().height) + 2 }, '*');
    const ojo = new ResizeObserver(avisar);
    if (caja.current) ojo.observe(caja.current);
    avisar();
    return () => ojo.disconnect();
  }, [cual, datos]);

  if (!que) return <p className="ref-insertado-aviso">Ese recuadro no existe.</p>;
  const listo = datos && datos.estado === 'publicado';
  const ps = listo ? datos.personas : [];
  const callaron = listo ? datos.no_respondieron.length : 0;
  const pct = (x) => `${(x / datos.invitados) * 100}%`;
  return (
    <div className="ref ref-insertado" ref={caja}>
      <div className="ref-hero">
        <p className="ref-kicker">{que.kicker}</p>
        <h1>{que.titulo}</h1>
        {error ? (
          <p className="ref-bajada">Los resultados no están disponibles en este momento.</p>
        ) : !datos ? (
          <p className="ref-bajada">Cargando...</p>
        ) : !listo ? (
          <>
            <p className="ref-procesando">
              <i aria-hidden="true" />
              Procesando respuestas
            </p>
            <p className="ref-bajada">
              Consultamos a {datos.invitados} referentes del sector de los biocombustibles. Las respuestas están llegando: se publican acá, con nombre y
              apellido.
            </p>
          </>
        ) : (
          <>
            <p className="ref-bajada">
              {cual === 'ejercicio'
                ? `Les propusimos a ${datos.invitados} referentes de los biocombustibles mirar la ley que vino del Senado sin saber qué régimen le toca a cada biocombustible. Esto es lo que contestó cada uno.`
                : `Les mostramos a ${datos.invitados} referentes de los biocombustibles lo que las empresas no integradas no van a poder ofrecer del volumen que la ley les reserva, y les preguntamos si lo tuvieron en cuenta y cuál es la solución.`}
            </p>
            <div className="ref-cifras">
              <div>
                <strong>{ps.length}</strong>
                <span>respondieron</span>
              </div>
              <div className="callo">
                <strong>{callaron}</strong>
                <span>entraron y no respondieron</span>
              </div>
              <div className="falta">
                <strong>{datos.sin_abrir}</strong>
                <span>todavía no entraron</span>
              </div>
            </div>
            <div className="ref-tira" role="img" aria-label={`De ${datos.invitados} invitados: ${ps.length} respondieron y ${callaron} entraron y no respondieron`}>
              <i className="si" style={{ width: pct(ps.length) }} />
              <i className="callo" style={{ width: pct(callaron) }} />
            </div>
          </>
        )}
      </div>

      {listo && (
        <>
          <p className="ref-leyenda">
            <span className="ref-punto biodiesel" /> Biodiésel <span className="ref-punto bioetanol" /> Bioetanol
            <small>Tocá un círculo para ver los nombres.</small>
          </p>
          {cual === 'ejercicio' ? (
            <ResumenPrimera ps={ps} />
          ) : (
            // el resumen: cada pregunta con cuántos eligieron cada opción y quiénes; lo que escribieron y el cruce quedan en el sitio
            <Preguntas2 ps={ps} resumen />
          )}
        </>
      )}

      <p className="ref-fuente">
        <a href={`${SITIO}${que.ruta}`} target="_blank" rel="noopener noreferrer">
          Ver todas las respuestas en explorarg.com
        </a>
        <span>Fuente: explorarg.com{datos?.actualizado ? ` · Actualizado el ${fechaLarga(datos.actualizado)}` : ''}</span>
      </p>
    </div>
  );
}

// El resumen de la primera consulta para insertar: las dos preguntas y los cambios pedidos (el detalle queda en el sitio)
function ResumenPrimera({ ps }) {
  const n = ps.length;
  const sin = ps.filter((p) => p.postura === 'sin_cambios');
  const conC = ps.filter((p) => p.postura === 'con_cambios');
  const ab = (p) => (p.aceptaA && p.aceptaB ? `${p.aceptaA}_${p.aceptaB}` : null);
  const cambios = CAMBIOS.map(([c]) => ({ c, quienes: conC.filter((p) => p.cambios?.includes(c)) })).sort((a, b) => b.quienes.length - a.quienes.length);
  return (
    <>
      <Seccion n="1" titulo="Sin saber qué régimen le va a tocar, ¿pediría aprobar la ley tal como vino o propondría cambios?">
        <div className="ref-duelo">
          <Panel titulo="Pediría aprobarla tal como vino" personas={sin} total={n} />
          <Panel titulo="Propondría cambios" personas={conC} total={n} fuerte />
        </div>
      </Seccion>
      {conC.length > 0 && (
        <Seccion titulo="Los cambios que piden" nota="Cada persona pudo elegir más de uno.">
          <div className="ref-ranking">
            {cambios.map(({ c, quienes }) => (
              <div key={c} className="ref-fila">
                <strong>{quienes.length}</strong>
                <div>
                  <p>{cambioCorto(c)}</p>
                  <span className="ref-pista">
                    <i style={{ width: `${(quienes.length / Math.max(conC.length, 1)) * 100}%` }} />
                  </span>
                  <Caras personas={quienes} />
                </div>
              </div>
            ))}
          </div>
        </Seccion>
      )}
      <Seccion n="2" titulo="¿Aceptaría para su biocombustible el régimen A? ¿Y el B?">
        <div className="ref-matriz">
          {CUADRANTES.map(([clave, titulo, lectura]) => {
            const quienes = ps.filter((p) => ab(p) === clave);
            return (
              <div key={clave} className={`ref-cuadrante ${clave === 'si_no' || clave === 'no_si' ? 'distinto' : ''}`}>
                <h3>
                  {titulo} <b>{quienes.length}</b>
                </h3>
                <p>{lectura}</p>
                <Caras personas={quienes} grande />
              </div>
            );
          })}
        </div>
      </Seccion>
    </>
  );
}
