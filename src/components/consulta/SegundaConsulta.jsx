import { useState } from 'react';
import { FALTANTE, PREGUNTAS2, elegida, enunciado, faltan2, visible } from '../../lib/consulta2.js';

// La segunda consulta (HDO, 4/12/2026): «La ley obliga a un corte, pero prohíbe que se cumpla».
// Va en la página personal de cada destinatario (src/pages/Consulta.jsx), arriba de la primera: el video llega
// hasta el total de los tres años y acá están las preguntas, con respuestas para elegir.
// Regla de HDO: primero se revisa en el usuario de prueba; el servidor la entrega solo a quien ya la puede ver.
// Las preguntas y las opciones están en src/lib/consulta2.js. Los textos son un borrador: los define HDO.

const miles = (n) => n.toLocaleString('es-AR');
const total = (campo) => FALTANTE.reduce((s, f) => s + f[campo], 0);

// Lo que falta cada año; con `sinTope`, también la columna sin el tope de 50.000 t
function Cuenta({ sinTope = false }) {
  return (
    <table className="cons-cuenta">
      <thead>
        <tr>
          <th>Toneladas que faltan</th>
          <th>{sinTope ? 'Con el tope' : 'Con la ley tal como está'}</th>
          {sinTope && <th>Sin el tope</th>}
        </tr>
      </thead>
      <tbody>
        {FALTANTE.map((f) => (
          <tr key={f.periodo}>
            <th>
              {f.periodo} <small>reserva de {f.corte}</small>
            </th>
            <td>{miles(f.conTope)}</td>
            {sinTope && <td>{f.sinTope ? miles(f.sinTope) : 'alcanza'}</td>}
          </tr>
        ))}
        <tr className="suma">
          <th>Tres años</th>
          <td>{miles(total('conTope'))}</td>
          {sinTope && <td>{miles(total('sinTope'))}</td>}
        </tr>
      </tbody>
    </table>
  );
}

export default function SegundaConsulta({ clave, persona, video, hayVideo, fecha, alGuardar, alCerrar }) {
  const inicial = persona.segunda.respuesta;
  const [r, setR] = useState(inicial?.r || {});
  const [textos, setTextos] = useState(inicial?.textos || {});
  const [texto, setTexto] = useState(inicial?.texto || '');
  const [guardada, setGuardada] = useState(inicial?.guardada || null);
  const [tocada, setTocada] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const tocar = () => {
    setTocada(true);
    setError('');
  };
  const elegir = (p, valor) => {
    tocar();
    if (!p.varias) return setR({ ...r, [p.id]: valor });
    const lista = r[p.id] || [];
    // en el orden de la lista, no en el que se fueron tildando
    return setR({ ...r, [p.id]: p.opciones.map(([v]) => v).filter((v) => (v === valor ? !lista.includes(v) : lista.includes(v))) });
  };

  const guardar = async () => {
    setGuardando(true);
    setError('');
    try {
      const resp = await fetch('/api/consulta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clave, accion: 'guardar2', acceso: persona.acceso, respuesta2: { r, textos, texto } }),
      });
      const datos = await resp.json().catch(() => ({}));
      if (resp.status === 410) return alCerrar();
      if (!resp.ok) throw new Error(datos.error || 'No se pudo guardar.');
      const nueva = datos.segunda?.respuesta;
      if (nueva) {
        setR(nueva.r);
        setTextos(nueva.textos);
        setTexto(nueva.texto);
        setGuardada(nueva.guardada);
      }
      setTocada(false);
      alGuardar(datos);
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const preguntas = PREGUNTAS2.filter((p) => visible(p, r));
  const falta = faltan2(r).length > 0;

  return (
    <>
      <p className="cons-cual">Segunda consulta</p>
      <h1>La ley obliga a un corte, pero prohíbe que se cumpla</h1>
      <p className="cons-nombre">{persona.nombre}</p>
      {/* Texto de entrada: borrador de Claude, lo define HDO */}
      <p className="cons-intro">
        La Cámara de Diputados ya tiene dos dictámenes sobre la ley de biocombustibles: el de mayoría, igual a la media sanción del Senado, y el de minoría. En
        los dos queda en pie un mismo efecto: la ley les reserva a las empresas no integradas un volumen y, al mismo tiempo, limita lo que cada una puede
        ofrecer.
      </p>
      <p className="cons-intro ultimo">
        El video lo explica en menos de un minuto. Debajo encontrará las preguntas, con respuestas para elegir. Podrá revisar o modificar su respuesta cuando
        lo desee, regresando a este mismo enlace.
      </p>

      <div className={`cons-cuerpo${hayVideo ? '' : ' sin-video'}`}>
        {video}

        <div className="cons-form">
          <div className="cons-bloque">
            <p className="cons-rotulo">La cuenta del video: lo que las empresas no integradas no van a poder ofrecer del volumen que la ley les reserva.</p>
            <Cuenta />
          </div>

          {preguntas.map((p, i) => (
            <fieldset key={p.id} className="cons-bloque">
              <legend>
                <b className="cons-num">{i + 1}.</b> {enunciado(p, r)}
              </legend>
              {p.id === 'tope' && <Cuenta sinTope />}
              {p.opciones.map(([valor, rotulo, pide]) => {
                const marcada = elegida(p, r, valor);
                const k = `${p.id}.${valor}`;
                return (
                  <div key={valor}>
                    <label className={`cons-opcion${marcada ? ' elegida' : ''}`}>
                      <input type={p.varias ? 'checkbox' : 'radio'} name={`c2-${p.id}`} checked={marcada} onChange={() => elegir(p, valor)} />
                      <span>{rotulo}</span>
                    </label>
                    {pide && marcada && (
                      <textarea
                        className="cons-escribe"
                        rows={3}
                        maxLength={4000}
                        aria-label={pide}
                        placeholder={pide}
                        value={textos[k] || ''}
                        onChange={(e) => {
                          tocar();
                          setTextos({ ...textos, [k]: e.target.value });
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </fieldset>
          ))}

          <div className="cons-bloque">
            <label className="cons-rotulo" htmlFor="cons2-texto">
              Este espacio es suyo: agregue lo que quiera decir.
            </label>
            <textarea
              id="cons2-texto"
              rows={5}
              maxLength={4000}
              value={texto}
              onChange={(e) => {
                tocar();
                setTexto(e.target.value);
              }}
            />
          </div>

          <p className="cons-publica">Su respuesta se publicará con su nombre en la página «Referentes de la industria».</p>
          <div className="cons-pie">
            <button type="button" className="cons-guardar" disabled={falta || guardando || (guardada && !tocada)} onClick={guardar}>
              {guardando ? 'Guardando...' : guardada ? 'Guardar los cambios' : 'Guardar mi respuesta'}
            </button>
            {error && <p className="cons-aviso error">{error}</p>}
            {!error && falta && tocada && <p className="cons-aviso">Para guardar, falta contestar si tuvo en cuenta este efecto.</p>}
            {!error && guardada && !tocada && <p className="cons-aviso">Su respuesta quedó guardada el {fecha(guardada)}. Puede cambiarla cuando quiera.</p>}
            {!error && guardada && tocada && !falta && <p className="cons-aviso">Hay cambios sin guardar.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
