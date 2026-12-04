import { Link } from 'react-router-dom';
import SectionNav from '../components/SectionNav.jsx';
import { SECCIONES_REFORMA } from '../lib/reforma.js';
import { RUTA_SITUACION } from '../lib/situacion.js';
import { fmt } from '../lib/format.js';
import datos from '../data/dictamen_minoria.json';
import './ReformaLey.css';
import './DictamenMinoria.css';

/**
 * "El dictamen de minoría, argumento por argumento" (/dictamen-de-minoria): cuarta página del
 * menú Cámara de Diputados de Reforma (HDO, 4/12/2026). Toma el informe del dictamen de minoría
 * de Diputados del 2/12/2026 (expediente 0058-S-2026, firmado por el diputado Javier Sánchez
 * Wrba) y le contesta argumento por argumento con el texto del propio dictamen, la media sanción
 * y los datos del sitio. El eje: el dictamen mantiene el artículo 39 (10% para el grupo
 * económico; 10% con tope de 50.000 t para la empresa elaboradora) y les suma a los grupos 18
 * meses sin límite; el informe no da ninguna razón para el tope y cada razón que da para los
 * grupos vale para la empresa no integrada independiente.
 *
 * Decisiones de HDO (4/12/2026): va en el menú Cámara de Diputados; nombra al Grupo Bahía
 * Energía (Bojanich) y al firmante del informe; el punto de Buenos Aires va, como dato; el PDF
 * del dictamen no se publica (las citas llevan el número de página del documento).
 *
 * Las citas son textuales. Las cifras salen de src/data/dictamen_minoria.json, que arma y
 * controla `python3 scripts/dictamen_minoria_json.py` con las mismas cuentas de la página
 * Situación; el 10% del artículo 39 se calcula sobre el segmento reservado.
 */
const t = (v) => `${fmt.int(v)} t`;
const pct = (v) => `${v.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const signo = (v) => `${v > 0 ? '+' : '-'}${fmt.int(Math.abs(v))} t`;

const TITULO = 'El dictamen de minoría sostiene la desigualdad entre empresas elaboradoras y grupos económicos';
const BAJADA =
  'El dictamen de minoría de Diputados sobre la ley de biocombustibles, del 2 de diciembre de 2026 y con informe del diputado Javier Sánchez Wrba, les reserva a las empresas no integradas cinco puntos del corte hasta el fin de la ley. Pero mantiene el artículo 39 tal como vino del Senado: el mismo 10% de límite de participación para la empresa elaboradora y para el grupo económico, y un tope de 50.000 toneladas solo para la empresa. Y agrega 18 meses en los que a los grupos ese límite no se les aplica. El informe tiene quince páginas: no da ninguna razón para el tope, y cada razón que da para los grupos vale, con más fuerza, para la empresa no integrada independiente. Lo que sigue son sus argumentos, uno por uno, contra el texto del propio dictamen y los datos de la Secretaría de Energía procesados en explorarg.com.';

const [P1, P2, P3, P4] = datos.periodos;
const A = datos.adecuacion;
const BA = datos.buenos_aires;
const MS = datos.media_sancion_2031;
const GRUPO = A.grupo;

/** Cita textual del informe o de una norma, con su fuente. */
function Cita({ fuente, children }) {
  return (
    <blockquote className="dm-cita">
      <p>«{children}»</p>
      {fuente && <cite>{fuente}</cite>}
    </blockquote>
  );
}

/* ── La desigualdad en toneladas: tres barras con la misma escala ── */
function Barras() {
  const max = A.capacidad;
  const ancho = (v) => `${(v / max) * 100}%`;
  return (
    <div className="dm-barras" role="img" aria-label={`Lo que puede ofrecer cada uno el primer año: empresa no integrada independiente ${t(P1.independiente)}, grupo económico ${t(P1.grupo)}, ${GRUPO} durante los 18 meses ${t(A.capacidad)}`}>
      <div className="dm-barra">
        <div className="dm-quien">
          <strong>Empresa no integrada independiente</strong>
          <span>10% con tope de 50.000 t, durante toda la ley</span>
        </div>
        <div className="dm-pista">
          <div className="dm-tramo dm-indep" style={{ width: ancho(P1.independiente) }} title={`Empresa no integrada independiente: ${t(P1.independiente)}`} />
          <div className="dm-tramo dm-saca" style={{ width: ancho(P1.saca) }} title={`Lo que el tope le saca el primer año: ${t(P1.saca)}`} />
          <div className="dm-valor">
            <b>{t(P1.independiente)}</b>
            <span>el tope le saca {t(P1.saca)}</span>
          </div>
        </div>
      </div>
      <div className="dm-barra">
        <div className="dm-quien">
          <strong>Grupo económico</strong>
          <span>10% del segmento, sin tope</span>
        </div>
        <div className="dm-pista">
          <div className="dm-tramo dm-grupo" style={{ width: ancho(P1.grupo) }} title={`Grupo económico, 10% del segmento: ${t(P1.grupo)}`} />
          <div className="dm-valor"><b>{t(P1.grupo)}</b></div>
        </div>
      </div>
      <div className="dm-barra">
        <div className="dm-quien">
          <strong>{GRUPO}, durante los 18 meses</strong>
          <span>ocho sociedades; cada planta cuenta sola</span>
        </div>
        <div className="dm-pista">
          <div className="dm-tramo dm-plazo" style={{ width: ancho(A.capacidad) }} title={`${GRUPO}, durante los 18 meses: ${t(A.capacidad)}`} />
          <div className="dm-valor"><b>{t(A.capacidad)}</b></div>
        </div>
      </div>
    </div>
  );
}

function TablaPeriodos() {
  return (
    <div className="dm-tabla-marco">
      <table className="dm-tabla">
        <thead>
          <tr>
            <th>Toneladas por año</th>
            {datos.periodos.map((p) => <th key={p.id} className="n">{p.rotulo}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Puntos del corte reservados a las no integradas</td>
            {datos.periodos.map((p) => <td key={p.id} className="n">{pct(p.reservado)}</td>)}
          </tr>
          <tr>
            <td>Límite del grupo económico (10% del segmento)</td>
            {datos.periodos.map((p) => <td key={p.id} className="n">{fmt.int(p.grupo)}</td>)}
          </tr>
          <tr>
            <td>Límite de la empresa no integrada independiente</td>
            {datos.periodos.map((p) => <td key={p.id} className="n">{fmt.int(p.independiente)}</td>)}
          </tr>
          <tr className="dm-fila-tope">
            <td>Lo que el tope le saca a cada una</td>
            {datos.periodos.map((p) => <td key={p.id} className="n">{fmt.int(p.saca)}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* ── Los ocho argumentos ── */
const ARGUMENTOS = [
  {
    titulo: 'Se mantienen los límites del artículo 39',
    pag: 'pág. 33',
    cita: 'Se mantienen, además, las pautas y los límites de participación por empresa elaboradora y por grupo económico establecidos en el artículo 39',
    respuesta: 'No es un argumento: es todo lo que el informe dice del tope de 50.000 toneladas. Y con su propio cambio lo vuelve permanente.',
    prueba: () => (
      <>
        <p>El artículo 39 fija el mismo porcentaje para los dos: 10%. A la empresa elaboradora le agrega «un tope máximo de cincuenta mil (50.000) toneladas». Al grupo económico, no. El informe no explica por qué.</p>
        <TablaPeriodos />
        <p>En la media sanción la diferencia se apagaba sola: desde 2031 el segmento reservado bajaba a {fmt.int(MS.reservado)} puntos, el 10% quedaba en {t(MS.grupo)} y el límite pasaba a ser el mismo para los dos. El dictamen de minoría reserva {fmt.int(P4.reservado)} puntos hasta el fin de la ley: el 10% queda en {t(P4.grupo)} y el tope sigue pesando los quince años.</p>
      </>
    ),
  },
  {
    titulo: 'Se constituyeron bajo reglas distintas',
    pag: 'pág. 35',
    cita: 'Se trata de estructuras empresariales constituidas bajo reglas distintas de las que ahora se pretende establecer. Por tal motivo, entendemos que resulta razonable otorgarles un plazo para adecuarse a las exigencias del nuevo régimen.',
    respuesta: 'La misma frase describe a las plantas de más de 50.000 toneladas. A los grupos, 18 meses. A la empresa independiente, ni un día.',
    prueba: () => (
      <>
        <p>Las plantas de Unitec Bio, Explora y Diaser se construyeron con la ley 26.093, de 2006, que no tenía ningún tope en toneladas. También son inversiones hechas bajo reglas distintas de las que ahora se pretende establecer.</p>
        <p>El grupo se adecua moviendo papeles: cambia quién es dueño de qué. Una planta no se adecua: no se achica. Para la empresa independiente el tope rige desde el primer día y no hay plazo que lo resuelva.</p>
        <p>Lo único que la ley le deja para ofrecer más es partirse en varias sociedades, es decir, convertirse en grupo económico. Una regla que le da más al que tiene varias sociedades que al que tiene una sola premia la forma societaria, no el precio.</p>
        <p>El informe fija su propia vara para la seguridad jurídica y la aplica solo a los grupos:</p>
        <Cita fuente="Informe, pág. 32">La decisión de modificar esas disposiciones debe contemplar las particularidades de la industria que se ha desarrollado bajo su vigencia.</Cita>
      </>
    ),
  },
  {
    titulo: 'La aplicación inmediata excluiría establecimientos',
    pag: 'pág. 35',
    cita: 'la aplicación inmediata de esta definición, conjuntamente con los criterios de clasificación de las empresas elaboradoras previstos en el artículo 36 y los límites de participación establecidos en el artículo 39, podría determinar la exclusión del segmento reservado de establecimientos industriales que actualmente abastecen el mercado interno',
    respuesta: 'Nadie queda excluido: al grupo se le aplica el mismo 10% que a todos. Lo que el informe llama exclusión es dejar de vender por encima de ese límite.',
    prueba: () => (
      <>
        <div className="dm-cifras">
          <div><b>{t(A.ventas12)}</b><span>vendió al corte el {GRUPO} en los doce meses a {datos.corte_datos}, con ocho sociedades</span></div>
          <div><b>{t(A.limite_grupo)}</b><span>podría ofrecer el primer año con el límite por grupo, el mismo 10% de todos</span></div>
          <div><b>{t(A.capacidad)}</b><span>puede ofrecer durante los 18 meses, con cada planta contada sola: el {pct(A.pct_grupo)} del segmento</span></div>
        </div>
        <p>La diferencia entre la primera cifra y la segunda es lo que el informe llama exclusión. Para evitarla, el dictamen suspende el límite por 18 meses.</p>
        <p>La empresa no integrada independiente queda en {t(datos.tope)}, el {pct(A.pct_independiente)} del segmento, desde el primer día. A eso el informe no lo llama exclusión y no le dedica una línea.</p>
      </>
    ),
  },
  {
    titulo: 'No modificamos la definición de grupo económico',
    pag: 'pág. 35',
    cita: 'No proponemos modificar la definición de grupo económico ni establecer excepciones permanentes en beneficio de determinadas empresas.',
    respuesta: 'El texto del dictamen dice otra cosa: saca de la definición el párrafo de la continuidad del grupo y deja que un cambio societario hecho en esos 18 meses alcance para salir del límite.',
    prueba: () => (
      <>
        <p>La media sanción cierra el inciso c) del artículo 36 con este párrafo. En el dictamen de minoría ya no está, y el informe no dice que lo saca:</p>
        <Cita fuente="Media sanción del Senado, art. 36 c)">Continuidad del grupo económico. A los efectos de la presente ley, cuando las condiciones de control, influencia significativa o los vínculos especiales previstos en este inciso hubieren existido al 31 de diciembre de 2025 o se configuraran con posterioridad a dicha fecha, las modificaciones en la composición o estructura societaria posteriores no serán suficientes, por sí solas, para desvirtuar la existencia del grupo económico.</Cita>
        <p>En su lugar va el plazo de 18 meses, que termina así:</p>
        <Cita fuente="Dictamen de minoría, art. 36 c)">Vencido el plazo, la participación en dicho segmento y la aplicación del límite por grupo se determinarán conforme a los vínculos económicos efectivamente existentes, cuya modificación deberá acreditarse ante la autoridad de aplicación.</Cita>
        <p>Con la media sanción, un cambio societario no alcanzaba, por sí solo, para dejar de ser grupo. Con el dictamen de minoría hay 18 meses para hacerlo y alcanza con acreditarlo ante la autoridad de aplicación.</p>
        <p>Tampoco es una regla para todos. Alcanza a las empresas que hoy están habilitadas e integran un grupo: {datos.grupos.length === 4 ? 'cuatro' : datos.grupos.length} grupos, con {datos.sociedades_en_grupos} de las {datos.no_integradas} empresas no integradas que venden al corte.</p>
        <div className="dm-tabla-marco">
          <table className="dm-tabla dm-tabla-corta">
            <thead>
              <tr><th>Grupo económico</th><th className="n">Sociedades</th><th className="n">Capacidad registrada (t)</th></tr>
            </thead>
            <tbody>
              {datos.grupos.map((g) => (
                <tr key={g.nombre}><td>{g.nombre}</td><td className="n">{g.sociedades}</td><td className="n">{fmt.int(g.capacidad)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Quién decide si la adecuación es real: la autoridad de aplicación. Una página antes, y para otra cosa, el mismo informe dice:</p>
        <Cita fuente="Informe, pág. 34">las condiciones mínimas de participación en el mercado establecidas por este Congreso no deben quedar sujetas a la discrecionalidad de un funcionario</Cita>
      </>
    ),
  },
  {
    titulo: 'Cada empresa deberá ganarse su participación',
    pag: 'pág. 33',
    cita: 'Cada empresa deberá ganarse esa participación compitiendo en precio, eficiencia y condiciones comerciales.',
    respuesta: 'Con el tope, lo que las reglas dejan ofrecer no alcanza para cubrir lo que la ley reserva. Y lo que falta, durante los 18 meses, solo lo puede poner un grupo.',
    prueba: () => (
      <>
        <p>Esta es la cuenta del artículo 39 tal como queda, con el límite por grupo aplicado:</p>
        <div className="dm-tabla-marco">
          <table className="dm-tabla">
            <thead>
              <tr><th>Toneladas por año</th><th className="n">Lo que la ley reserva</th><th className="n">Lo que las reglas dejan ofrecer</th><th className="n">Saldo</th></tr>
            </thead>
            <tbody>
              {datos.periodos.map((p) => (
                <tr key={p.id} className={p.saldo < 0 ? 'dm-fila-tope' : undefined}>
                  <td>{p.rotulo}</td><td className="n">{fmt.int(p.segmento)}</td><td className="n">{fmt.int(p.permitido)}</td><td className="n">{signo(p.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Cuando lo permitido es menos que lo reservado, nadie compite: toda tonelada permitida se vende.</p>
        <p>Durante los 18 meses el dictamen cubre ese faltante soltando a los grupos. Todas las no integradas menos el {GRUPO} pueden ofrecer, juntas, {t(A.demas)}. El segmento necesita {t(P1.segmento)} el primer año. Las {t(A.solo_el_grupo)} que faltan solo las puede poner ese grupo: por esas toneladas no compite con nadie.</p>
        <p>Vencido el plazo, si los grupos siguen siendo grupos, el faltante vuelve: {t(-P2.saldo)} por año hasta 2028 y {t(-P3.saldo)} en 2029.</p>
        <p>Mientras tanto, la empresa independiente que ofrezca el mejor precio no puede vender una tonelada más. Es lo que el informe le critica al régimen vigente:</p>
        <Cita fuente="Informe, pág. 25">una empresa puede realizar importantes esfuerzos para mejorar su competitividad sin que ello se traduzca necesariamente en una mayor participación en el mercado</Cita>
      </>
    ),
  },
  {
    titulo: 'Las diferencias estructurales no pueden ser ignoradas',
    pag: 'pág. 30',
    cita: 'estas diferencias estructurales no pueden ser ignoradas al momento de establecer las reglas de funcionamiento de un mercado cuya demanda está determinada por una obligación impuesta por el propio Estado',
    respuesta: 'Entre la empresa no integrada independiente y el grupo de empresas no integradas no hay ninguna diferencia estructural: las dos compran el aceite. Y el límite más alto es para el más grande.',
    prueba: () => (
      <>
        <p>La diferencia que el informe describe es una sola: la empresa integrada produce su propio aceite, que es cerca del 80% del costo, y la no integrada lo compra (pág. 29). Por eso propone dos segmentos.</p>
        <p>Dentro del segmento no integrado esa diferencia no existe. Independiente o en grupo, todas compran el aceite en el mercado.</p>
        <p>El informe suma las «diferencias de escala productiva, capacidad financiera» (pág. 29) como razón para cuidar al que tiene menos. Dentro del segmento, el que tiene más escala y más capacidad financiera es el grupo. Y es al grupo al que el dictamen le deja el límite más alto.</p>
        <p>El propio dictamen muestra que para limitar la participación no hacen falta toneladas. En bioetanol el límite es 20% por empresa (art. 9). En biodiésel, 10% para el grupo (art. 39). El único tope de venta en toneladas de toda la ley es el de la empresa no integrada independiente. El informe pide, para comparar el biodiésel con el bioetanol, lo que acá no da:</p>
        <Cita fuente="Informe, pág. 31">Las inversiones realizadas, los puestos de trabajo generados y la importancia de estos establecimientos industriales para las economías regionales merecen la misma consideración</Cita>
      </>
    ),
  },
  {
    titulo: 'No proponemos preservar el sistema de cupos',
    pag: 'pág. 30',
    cita: 'No estamos proponiendo compensar las diferencias de competitividad mediante subsidios, garantizar la rentabilidad de determinadas empresas ni preservar el sistema vigente de asignación de cupos y fijación de precios.',
    respuesta: 'El tope de 50.000 toneladas es el número del sistema de cupos: viene del artículo 11 de la ley 27.640, la que el dictamen deroga.',
    prueba: () => (
      <>
        <p>La ley 27.640 reparte el corte por cupos y fija este máximo:</p>
        <Cita fuente="Ley 27.640, art. 11">límite máximo de cincuenta mil (50.000) toneladas anuales en el caso de las empresas con escala superior</Cita>
        <p>El informe recuerda que su espacio rechazó esa ley en 2021 por «un intervencionismo estatal que creemos excesivo» (pág. 23) y comparte derogarla (art. 40). El dictamen la deroga y conserva su tope.</p>
        <Cita fuente="Informe, págs. 25 y 26">Queremos que las empresas crezcan por su capacidad de invertir, producir, innovar y competir, y no porque un funcionario de turno decida asignarles un mayor cupo de mercado.</Cita>
        <p>Un tope en toneladas es un cupo máximo escrito en la ley: no depende del precio que ofrezca la empresa ni de lo que invierta.</p>
        <p>Y no acompaña al mercado. El informe destaca dos veces que el corte sube de 7,5% a 10%, una expansión del orden del 33% (págs. 27 y 36). Un porcentaje se mueve con el mercado. Un tope en toneladas queda donde está.</p>
      </>
    ),
  },
  {
    titulo: 'Una dimensión federal',
    pag: 'pág. 28',
    cita: 'Tan solo en la provincia de Buenos Aires se encuentran radicadas diez empresas elaboradoras que representan aproximadamente el cuarenta por ciento (40%) de las cantidades asignadas para el abastecimiento del mercado interno.',
    respuesta: 'De esas diez empresas, siete son del mismo grupo económico.',
    prueba: () => (
      <>
        <p>Con los datos de la Secretaría de Energía de octubre de 2025 a {datos.corte_datos}, las empresas con cupo son {BA.empresas_pais} y las de la provincia de Buenos Aires, {BA.empresas.length === 10 ? 'diez' : BA.empresas.length}. Tuvieron el {pct(BA.pct_del_pais)} del cupo del país.</p>
        <div className="dm-tabla-marco">
          <table className="dm-tabla dm-tabla-corta">
            <thead>
              <tr><th>Empresa de la provincia de Buenos Aires</th><th>Grupo económico</th><th className="n">Cupo en doce meses (t)</th></tr>
            </thead>
            <tbody>
              {BA.empresas.map((e) => (
                <tr key={e.nombre} className={e.del_grupo ? 'dm-fila-grupo' : undefined}>
                  <td>{e.nombre}</td><td>{e.del_grupo ? GRUPO : '-'}</td><td className="n">{fmt.int(e.cupo)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={2}>Las siete sociedades del {GRUPO}</td><td className="n">{fmt.int(BA.cupo_del_grupo)}</td></tr>
              <tr><td colSpan={2}>Las diez empresas</td><td className="n">{fmt.int(BA.cupo)}</td></tr>
            </tfoot>
          </table>
        </div>
        <p>Las siete sociedades del {GRUPO} tuvieron el {pct(BA.pct_del_grupo)} del cupo de la provincia.</p>
        <p>Las tres empresas a las que alcanza el tope están en Santa Fe (Unitec Bio y Explora) y en San Luis (Diaser). El informe pide «la misma consideración, independientemente de la provincia en la que se encuentren radicados» (pág. 31).</p>
      </>
    ),
  },
];

const ARTICULOS = [
  { n: '16', que: 'Igualdad ante la ley', por: 'mismo segmento y mismo 10%, con un techo distinto según la forma societaria' },
  { n: '14', que: 'Industria lícita', por: 'una empresa habilitada no puede ofrecer lo que sí puede ofrecer un grupo' },
  { n: '17', que: 'Propiedad', por: 'una inversión hecha bajo otra ley, limitada por una regla que no rige para los grupos' },
  { n: '28', que: 'Razonabilidad', por: 'el medio contradice el fin que la ley declara: la competencia' },
  { n: '42', que: 'Defensa de la competencia', por: 'toneladas que un solo oferente puede poner sin competir' },
];

function Argumento({ n, a }) {
  return (
    <article className="dm-arg" id={`argumento-${n}`}>
      <header className="dm-arg-cab">
        <span className="dm-num" aria-hidden="true">{n}</span>
        <h3>«{a.titulo}»</h3>
      </header>
      <div className="dm-par">
        <div className="dm-dice">
          <div className="dm-rot">Dice el informe · {a.pag}</div>
          <p>«{a.cita}»</p>
        </div>
        <div className="dm-resp">
          <div className="dm-rot">Lo que dicen el texto y los datos</div>
          <p>{a.respuesta}</p>
        </div>
      </div>
      <details className="dm-prueba">
        <summary>La prueba</summary>
        <div className="cuerpo">{a.prueba()}</div>
      </details>
    </article>
  );
}

export default function DictamenMinoria() {
  return (
    <>
      <SectionNav sections={SECCIONES_REFORMA} />
      <div className="articulo-reforma dm">
        <div className="ar-sticky">
          <div className="marco ar-encabezado">
            <div className="ar-encabezado-fila dm-encabezado">
              <div className="kicker">Cámara de Diputados · Dictamen de minoría del 2 de diciembre de 2026</div>
              <h1>{TITULO}</h1>
              <div className="firma">por Hilarión Del Olmo - Presidente - Explora S.A.</div>
            </div>
          </div>
        </div>

        <div className="ar-contenido">
          <div className="marco">
            <p className="dm-bajada">{BAJADA}</p>

            <section className="dm-seccion">
              <h2>La desigualdad, en toneladas</h2>
              <p className="dm-entrada">Lo que el dictamen de minoría deja ofrecer en el segmento reservado a las no integradas durante el primer año, cuando ese segmento es de {t(P1.segmento)}. Las tres barras están en la misma escala.</p>
              <Barras />
              <div className="dm-tabla-marco">
                <table className="dm-tabla dm-compara">
                  <thead>
                    <tr><th>Qué le da el dictamen a cada uno</th><th>Empresa no integrada independiente</th><th>Grupo económico</th></tr>
                  </thead>
                  <tbody>
                    <tr><td>Límite de participación (art. 39)</td><td>10%, con un tope de 50.000 t</td><td>10%, sin tope</td></tr>
                    <tr><td>Plazo para adecuarse (art. 36)</td><td>Ninguno</td><td>18 meses</td></tr>
                    <tr><td>Durante ese plazo</td><td>{t(datos.tope)}</td><td>Cada planta cuenta sola: el límite por grupo no se aplica</td></tr>
                    <tr><td>Un cambio societario</td><td>No cambia nada: el tope es en toneladas</td><td>Vale, con acreditarlo ante la autoridad de aplicación</td></tr>
                    <tr><td>De 2030 al fin de la ley</td><td>{t(P4.independiente)}</td><td>{t(P4.grupo)}</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section className="dm-seccion">
              <h2>Los argumentos del informe, uno por uno</h2>
              <p className="dm-entrada">Cada argumento va con la cita textual y su página. Debajo, la respuesta en un renglón y, plegada, la prueba.</p>
              {ARGUMENTOS.map((a, i) => <Argumento key={a.titulo} n={i + 1} a={a} />)}
            </section>

            <section className="dm-seccion">
              <h2>Lo que queda en pie</h2>
              <p className="dm-entrada">El mismo segmento, la misma subasta, el mismo 10%. Y un techo distinto según la forma societaria: una sociedad sola, 50.000 toneladas; varias sociedades bajo un mismo dueño, el 10% entero y 18 meses sin límite. Esa diferencia no tiene una sola razón escrita en el informe. El dictamen de minoría les resuelve el problema a los grupos económicos y deja en pie el de la empresa no integrada independiente.</p>
              <ul className="dm-articulos" aria-label="Artículos de la Constitución Nacional">
                {ARTICULOS.map((x) => (
                  <li key={x.n}>
                    <b>Art. {x.n}</b>
                    <strong>{x.que}</strong>
                    <span>{x.por}</span>
                  </li>
                ))}
              </ul>
              <div className="dm-pedido">
                <div className="dm-rot">Lo que pedimos</div>
                <p>Eliminar el tope de 50.000 toneladas y que todos, empresas y grupos económicos, participen hasta el mismo límite.</p>
                <p className="dm-pedido-nota">No reclamamos beneficios ni toneladas: pedimos que nos devuelvan la libertad de competir por el mismo límite de participación que los grupos económicos.</p>
              </div>
            </section>

            <div className="pie dm-pie">
              <p><b>Fuentes.</b> Dictamen de minoría de las comisiones de Energía y Combustibles, de Presupuesto y Hacienda y de Agricultura y Ganadería de la Cámara de Diputados sobre el expediente 0058-S-2026, del 2 de diciembre de 2026: articulado e informe, firmado por el diputado nacional Javier Sánchez Wrba. Las citas llevan el número de página de ese documento. Media sanción del Senado del 17 de septiembre de 2026. Ley 27.640.</p>
              <p><b>Datos y método.</b> Secretaría de Energía, procesados en explorarg.com: gas oil, cupo y ventas al corte de octubre de 2025 a {datos.corte_datos}, y capacidad registrada de las {datos.no_integradas} empresas no integradas que venden al corte. El 10% del artículo 39 se calcula sobre el segmento reservado a las no integradas. La cuenta del primer año, oferente por oferente, está en <Link to={RUTA_SITUACION}>Situación</Link>.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
