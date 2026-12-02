import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Burbujas, { iniciales } from './Burbujas.jsx';
import './Posiciones.css';

/**
 * "Quién dice qué" (área reservada, /suscriptores/posiciones): las posiciones sobre la ley de
 * biocombustibles, una por persona. De uso interno: está detrás de los candados del área y no tiene
 * ruta pública.
 *
 * Dos vistas:
 *  - `base`: la vara, las burbujas (una por persona, agrupadas por postura o por sector) y la lista
 *    en una línea;
 *  - `base/<id>`: la página de la persona.
 *
 * Este archivo es solo el molde. Todo lo que se lee (quién entra, cómo se presenta a cada persona,
 * las preguntas y los textos en prosa) llega en `datos`, que entrega api/reservada.js: no está en el
 * repositorio ni viaja con la página. Los arma scripts/posiciones_json.py.
 */

/* Texto del relevamiento: trae enlaces [texto](url) y negritas **así** */
function Texto({ children }) {
  const partes = [];
  const re = /\[([^[\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*/g;
  let m;
  let i = 0;
  let k = 0;
  while ((m = re.exec(children))) {
    if (m.index > i) partes.push(children.slice(i, m.index));
    partes.push(m[1]
      ? <a key={k += 1} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>
      : <strong key={k += 1}>{m[3]}</strong>);
    i = re.lastIndex;
  }
  if (i < children.length) partes.push(children.slice(i));
  return partes;
}

function Cara({ p, tam = 44 }) {
  return (
    <span className="pos-avatar" style={{ width: tam, height: tam, fontSize: Math.round(tam * 0.36), '--c': `var(--s-${p.sector})` }}>
      {p.foto ? <img src={p.foto} alt="" /> : iniciales(p.nombre)}
    </span>
  );
}

function Cabecera({ kicker, titulo, firma, cargo = false }) {
  return (
    <div className="ar-sticky">
      <div className="marco ar-encabezado">
        <div className="pos-encabezado">
          <div className="kicker">{kicker}</div>
          <h1>{titulo}</h1>
          <div className={`firma ${cargo ? 'pos-cargo' : ''}`}>{firma}</div>
        </div>
      </div>
    </div>
  );
}

/* ── La vara ── */
function Vara({ datos }) {
  const t = datos.textos;
  return (
    <section className="pos-vara" aria-label={t.vara_titulo}>
      <div className="pos-vara-texto">
        <h2>{t.vara_titulo}</h2>
        {t.vara.map((parrafo) => <p key={parrafo.slice(0, 24)}>{parrafo}</p>)}
      </div>
      <ol className="pos-vara-preguntas">
        {datos.vara.map((v, i) => (
          <li key={v.id} className={`pos-v pos-v-${v.id}`}>
            <span className="pos-v-n">{i + 1}</span>
            <b>{v.titulo}</b>
            <span className="pos-v-pregunta">{v.pregunta}</span>
            <small>{v.norma}</small>
          </li>
        ))}
      </ol>
      <p className="pos-fuente">
        Fuente: {t.vara_fuente} El examen completo está en{' '}
        <Link to="/ley-biocombustibles-propia-vara">El proyecto medido contra su propia vara</Link>.
      </p>
    </section>
  );
}

function Indice({ datos, base }) {
  const t = datos.textos;
  const personas = datos.personas;
  const [modo, setModo] = useState('postura');
  const [filtro, setFiltro] = useState(null); // un valor de la leyenda: deja encendidas solo esas burbujas
  const agrupar = useMemo(() => [
    { id: 'postura', label: 'Por postura', grupos: datos.posturas, de: (p) => p.postura, color: (p) => `var(--s-${p.sector})`, leyenda: datos.sectores, deLeyenda: (p) => p.sector, variable: 's' },
    { id: 'sector', label: 'Por sector', grupos: datos.sectores, de: (p) => p.sector, color: (p) => `var(--p-${p.postura})`, leyenda: datos.posturas, deLeyenda: (p) => p.postura, variable: 'p' },
  ], [datos]);
  const rotulos = useMemo(() => ({
    postura: Object.fromEntries(datos.posturas.map((x) => [x.id, x.label])),
    sector: Object.fromEntries(datos.sectores.map((x) => [x.id, x.label])),
  }), [datos]);
  const m = agrupar.find((a) => a.id === modo);
  const grupoDe = useCallback((p) => m.de(p), [m]);
  const apagada = (p) => filtro != null && m.deLeyenda(p) !== filtro;
  const rotuloDe = (p) => `${rotulos.postura[p.postura]} · ${rotulos.sector[p.sector]}`;

  return (
    <div className="articulo-reforma pos">
      <Cabecera kicker={t.kicker} titulo={t.titulo} firma={t.firma} />
      <div className="ar-contenido">
        <div className="marco">
          <p className="pos-bajada">{t.bajada}</p>

          <Vara datos={datos} />

          <section aria-label="Las posiciones">
            <div className="pos-controles">
              <h2>Las posiciones</h2>
              <div className="pos-seg" role="group" aria-label="Cómo agrupar">
                {agrupar.map((a) => (
                  <button key={a.id} type="button" className={a.id === modo ? 'activo' : ''} aria-pressed={a.id === modo} onClick={() => { setModo(a.id); setFiltro(null); }}>
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="pos-leyenda" role="group" aria-label="Color de las burbujas">
              <span className="pos-leyenda-rotulo">El color es {modo === 'postura' ? 'el sector' : 'la postura'}:</span>
              {m.leyenda.filter((x) => personas.some((p) => m.deLeyenda(p) === x.id)).map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className={`pos-chip ${filtro === x.id ? 'activo' : ''}`}
                  aria-pressed={filtro === x.id}
                  style={{ '--c': `var(--${m.variable}-${x.id})` }}
                  onClick={() => setFiltro(filtro === x.id ? null : x.id)}
                >
                  <i aria-hidden="true" />{x.label}
                </button>
              ))}
            </div>
            <Burbujas personas={personas} grupos={m.grupos} grupoDe={grupoDe} colorDe={m.color} apagada={apagada} rotuloDe={rotuloDe} raiz={base} />
            <p className="pos-ayuda">{t.ayuda}</p>
          </section>

          <section className="pos-lista" aria-label="Todas las posiciones, en una línea">
            <h2>Todas, en una línea</h2>
            {m.grupos.filter((g) => personas.some((p) => m.de(p) === g.id)).map((g) => (
              <div key={g.id} className="pos-lista-grupo">
                <h3>{g.label} <small>{personas.filter((p) => m.de(p) === g.id).length}</small></h3>
                <ul>
                  {personas.filter((p) => m.de(p) === g.id).map((p) => (
                    <li key={p.id}>
                      <Link to={`${base}/${p.id}`}>
                        <Cara p={p} tam={38} />
                        <span className="pos-lista-cuerpo">
                          <b>{p.nombre}</b> <span className="pos-lista-cargo">{p.cargo}</span>
                          <span className="pos-lista-resumen">{p.resumen}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>

          <p className="pos-pie">{t.pie}</p>
        </div>
      </div>
    </div>
  );
}

/* ── La página de cada persona ── */
function Persona({ datos, p, base }) {
  const t = datos.textos;
  const postura = datos.posturas.find((x) => x.id === p.postura);
  const sector = datos.sectores.find((x) => x.id === p.sector);
  const vara = Object.fromEntries(datos.vara.map((v) => [v.id, v]));
  const orden = datos.personas.filter((x) => x.postura === p.postura);
  const i = orden.indexOf(p);
  const anterior = orden[i - 1];
  const siguiente = orden[i + 1];
  const propias = p.preguntas;
  useEffect(() => { document.title = `${p.nombre} · Quién dice qué · Explorarg Marketscan`; }, [p]);

  return (
    <div className="articulo-reforma pos">
      <Cabecera kicker={`Quién dice qué · ${sector.label}`} titulo={p.nombre} firma={p.cargo} cargo />
      <div className="ar-contenido">
        <div className="marco">
          <Link to={base} className="pos-volver">← Todas las posiciones</Link>

          <section className="pos-hero">
            <Cara p={p} tam={104} />
            <div className="pos-hero-cuerpo">
              <span className={`pos-sello pos-sello-${p.postura}`}>{postura.label}</span>
              <p className="pos-hero-resumen">{p.resumen}</p>
              {p.frase && (
                <blockquote className="pos-frase">
                  <p>«{p.frase.texto}»</p>
                  <footer>{p.frase.fuente}</footer>
                </blockquote>
              )}
              {p.fotoCredito && (
                <p className="pos-foto-credito">
                  {p.fotoCredito.url
                    ? <a href={p.fotoCredito.url} target="_blank" rel="noopener noreferrer">{p.fotoCredito.texto}</a>
                    : p.fotoCredito.texto}
                </p>
              )}
            </div>
          </section>

          <section className="pos-bloque">
            <h2>Lo que dijo</h2>
            <p className="pos-nota">{t.dijo_nota}</p>
            <ul className="pos-declaraciones">
              {p.declaraciones.map((d, k) => (
                // eslint-disable-next-line react/no-array-index-key
                <li key={k}>
                  <div className="pos-decl-cab">
                    <b><Texto>{d.fecha}</Texto></b>
                    <span>{d.postura}</span>
                  </div>
                  <p><Texto>{d.texto}</Texto></p>
                  {d.enlaces.length > 0 && (
                    <div className="pos-decl-fuentes">
                      Fuente:{' '}
                      {d.enlaces.map((e, j) => (
                        // eslint-disable-next-line react/no-array-index-key
                        <span key={j}>{j > 0 && ' · '}<a href={e.url} target="_blank" rel="noopener noreferrer">{e.label}</a></span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          {p.dichoDato.length > 0 && (
            <section className="pos-bloque">
              <h2>Sus frases, contrastadas con los datos</h2>
              <p className="pos-nota">De la serie <Link to="/del-dicho-al-dato">Del dicho al dato</Link>: {t.dicho_nota}</p>
              <ul className="pos-dicho">
                {p.dichoDato.map((e) => (
                  <li key={e.n}>
                    <Link to={`/del-dicho-al-dato/${e.n}`}>
                      <span>«{e.cita}»</span>
                      <b>{e.sello}</b>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="pos-bloque">
            <h2>{t.preguntas_titulo}</h2>
            <p className="pos-nota">{propias.length > 0 ? t.preguntas_nota_propias : t.preguntas_nota}</p>
            <ol className="pos-preguntas">
              {datos.vara.map((v) => (
                <li key={v.id} className={`pos-v-${v.id}`}>
                  <span className="pos-preg-vara">{v.titulo}</span>
                  <p>{v.comun}</p>
                </li>
              ))}
            </ol>
            {propias.length > 0 && (
              <>
                <h3>Sobre lo que dijo</h3>
                <ol className="pos-preguntas">
                  {propias.map((q, k) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <li key={k} className={`pos-v-${q.vara}`}>
                      <span className="pos-preg-vara">{vara[q.vara].titulo}</span>
                      <p>{q.texto}</p>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>

          <section className="pos-bloque pos-respuesta">
            <h2>{t.respuesta_titulo}</h2>
            <p>{t.respuesta.replace('{nombre}', p.nombre)}</p>
          </section>

          <nav className="pos-pasos" aria-label="Otras posiciones">
            {anterior ? <Link to={`${base}/${anterior.id}`}>← {anterior.nombre}</Link> : <span />}
            <Link to={base}>Todas las posiciones</Link>
            {siguiente ? <Link to={`${base}/${siguiente.id}`}>{siguiente.nombre} →</Link> : <span />}
          </nav>
        </div>
      </div>
    </div>
  );
}

/** `datos`: el conjunto "posiciones" del área reservada. `id`: la persona, si la dirección trae una. */
export default function Posiciones({ datos, id, base }) {
  const p = id ? datos.personas.find((x) => x.id === id) : null;
  if (id && !p) return <Navigate to={base} replace />;
  return p ? <Persona key={p.id} datos={datos} p={p} base={base} /> : <Indice datos={datos} base={base} />;
}
