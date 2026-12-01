import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SENADORES } from '../data/mapa-recinto.js';
import { CAMBIOS, MOTIVOS, RAZONES_HECHAS, Video } from './Consulta.jsx';
import { videoDelEjercicio } from '../lib/consulta.js';
import './Page.css';
import './Referentes.css';

// «Referentes de la industria» (/referentes-de-la-industria; HDO, 1/12/2026): los resultados de la consulta «El ejercicio».
// Decisiones de HDO: se publican **con nombres**, y hasta no tener un mínimo de 15 respuestas la página solo dice que
// se están procesando. Desde el 1/12/2026 la puede ver cualquiera (antes, solo suscriptores) y está en el menú.
// `?vista=...` la muestra armada con personas inventadas (modo de prueba).
// Los textos son un borrador: los define HDO.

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

export default function Referentes() {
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
function Seguimiento({ filas }) {
  const [filtro, setFiltro] = useState('todos');
  const cuantos = (s) => filas.filter((f) => f.situacion === s).length;
  const lista = filas
    .filter((f) => filtro === 'todos' || f.situacion === filtro)
    .sort((a, b) => ORDEN.indexOf(a.situacion) - ORDEN.indexOf(b.situacion) || (b.ultimo || '').localeCompare(a.ultimo || '') || a.nombre.localeCompare(b.nombre, 'es'));
  return (
    <Seccion titulo="Seguimiento, persona por persona" nota="Qué hizo hasta ahora cada invitado con su enlace. Tocá una situación para ver solo esas personas.">
      <div className="ref-filtros">
        {['todos', ...ORDEN].map((s) => (
          <button key={s} type="button" className={filtro === s ? 'activo' : ''} onClick={() => setFiltro(s)}>
            {s === 'todos' ? 'Todos' : SITUACIONES[s]} <b>{s === 'todos' ? filas.length : cuantos(s)}</b>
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
                  <em>{SITUACIONES[f.situacion]}</em>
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
