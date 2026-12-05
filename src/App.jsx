import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import { ThemeProvider } from './lib/theme.jsx';
import Nav from './components/Nav.jsx';
import Home from './pages/Home.jsx';
import mercadoData from './data/mercado.json';
import { fmt } from './lib/format.js';
// ReformaLey.css se carga acá, global, para que en el build quede siempre ANTES de las hojas de las
// páginas que la extienden (QueSeJuegaDiputados.css): si Vite la sirve como chunk compartido después,
// su reset `.articulo-reforma * { padding: 0 }` pisa los recuadros (visto en producción el 19/10/2026).
import './pages/ReformaLey.css';

const Mercado = lazy(() => import('./pages/Mercado.jsx'));
const Gestion = lazy(() => import('./pages/Gestion.jsx'));
const GasOil = lazy(() => import('./pages/GasOil.jsx'));
const Margenes = lazy(() => import('./pages/Margenes.jsx'));
const MarcoLegal = lazy(() => import('./pages/MarcoLegal.jsx'));
const Articulos = lazy(() => import('./pages/Articulos.jsx'));
const ReformaLey = lazy(() => import('./pages/ReformaLey.jsx'));
const PropuestaLey = lazy(() => import('./pages/PropuestaLey.jsx'));
const PropuestaOptimizada = lazy(() => import('./pages/PropuestaOptimizada.jsx'));
const AnalisisDictamen = lazy(() => import('./pages/AnalisisDictamen.jsx'));
const MapaFirmas = lazy(() => import('./pages/MapaFirmas.jsx'));
const MapaRecinto = lazy(() => import('./pages/MapaRecinto.jsx'));
const MapaDiputados = lazy(() => import('./pages/MapaDiputados.jsx'));
const ImpresoLey = lazy(() => import('./pages/ImpresoLey.jsx'));
const ImpresoA3 = lazy(() => import('./pages/ImpresoA3.jsx'));
const Infografia = lazy(() => import('./pages/Infografia.jsx'));
const ExportGrafico = lazy(() => import('./pages/ExportGrafico.jsx'));
const CincoMinutos = lazy(() => import('./pages/CincoMinutos.jsx'));
const QueSeJuegaDiputados = lazy(() => import('./pages/QueSeJuegaDiputados.jsx'));
const LeyBiocombustiblesVara = lazy(() => import('./pages/LeyBiocombustiblesVara.jsx'));
const DictamenMinoria = lazy(() => import('./pages/DictamenMinoria.jsx'));
const CeprebRepartir = lazy(() => import('./pages/CeprebRepartir.jsx'));
const RelacionPrecioAceite = lazy(() => import('./pages/RelacionPrecioAceite.jsx'));
const DichoDato = lazy(() => import('./pages/DichoDato.jsx'));
const Situacion = lazy(() => import('./pages/Situacion.jsx'));
const Agente = lazy(() => import('./pages/Agente.jsx'));
const Suscriptores = lazy(() => import('./pages/Suscriptores.jsx'));
const Consulta = lazy(() => import('./pages/Consulta.jsx'));
const Referentes = lazy(() => import('./pages/Referentes.jsx'));
// La versión de los resultados hecha para mostrarse dentro de otra página (medios): /insertar/referentes/<consulta>
const ReferentesInsertado = lazy(() => import('./pages/Referentes.jsx').then((m) => ({ default: m.Insertado })));
const Tutoriales = lazy(() => import('./pages/Tutoriales.jsx'));
const AcercaDe = lazy(() => import('./pages/AcercaDe.jsx'));

// Lo que es del sitio y no va en las páginas hechas para insertarse en otra (/insertar/...): el menú y el pie
function SoloSitio({ children }) {
  const { pathname } = useLocation();
  return pathname.startsWith('/insertar/') ? null : children;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
      <ScrollToTop />
      <SoloSitio>
        <Nav />
      </SoloSitio>
      <Suspense fallback={<div className="page-loading">Cargando…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/mercado/:seccion?" element={<Mercado />} />
          <Route path="/gestion/:seccion?" element={<Gestion />} />
          <Route path="/gas-oil/:seccion?" element={<GasOil />} />
          <Route path="/margenes/:seccion?" element={<Margenes />} />
          <Route path="/marco-legal" element={<MarcoLegal />} />
          <Route path="/articulos" element={<Articulos />} />
          <Route path="/reforma-ley-27640" element={<ReformaLey />} />
          <Route path="/propuesta-s0809-2026" element={<PropuestaLey />} />
          <Route path="/propuesta-optimizada" element={<PropuestaOptimizada />} />
          <Route path="/analisis-dictamen" element={<AnalisisDictamen />} />
          <Route path="/mapa-firmas" element={<MapaFirmas />} />
          <Route path="/mapa-recinto" element={<MapaRecinto />} />
          <Route path="/mapa-diputados" element={<MapaDiputados />} />
          <Route path="/impreso-reforma-27640" element={<ImpresoLey />} />
          <Route path="/impreso-a3" element={<ImpresoA3 />} />
          <Route path="/infografia" element={<Infografia />} />
          <Route path="/cinco-minutos" element={<CincoMinutos />} />
          <Route path="/que-se-juega-en-diputados" element={<QueSeJuegaDiputados esquemas />} />
          {/* Respaldo: la versión de texto del artículo, fuera del menú (HDO, 19/10/2026) */}
          <Route path="/que-se-juega-en-diputados-texto" element={<QueSeJuegaDiputados />} />
          <Route path="/que-se-juega-en-diputados-esquemas" element={<Navigate to="/que-se-juega-en-diputados" replace />} />
          <Route path="/ley-biocombustibles-propia-vara" element={<LeyBiocombustiblesVara />} />
          <Route path="/dictamen-de-minoria" element={<DictamenMinoria />} />
          <Route path="/respuesta-documento-cepreb" element={<CeprebRepartir />} />
          <Route path="/relacion-precio-aceite" element={<RelacionPrecioAceite />} />
          <Route path="/del-dicho-al-dato/:n?" element={<DichoDato />} />
          <Route path="/situacion/:fecha?" element={<Situacion />} />
          <Route path="/cepreb-quiere-repartir" element={<Navigate to="/respuesta-documento-cepreb" replace />} />
          <Route path="/agente/:seccion?" element={<Agente />} />
          {/* nombres anteriores y atajos: todo vive en Agente Explorarg */}
          <Route path="/poligrafo" element={<Navigate to="/agente" replace />} />
          <Route path="/analista" element={<Navigate to="/agente/analista" replace />} />
          {/* Área reservada, de uso interno: hay que estar logueado y autorizado (HDO, 27/11/2026) */}
          <Route path="/suscriptores/:seccion?/:id?" element={<Suscriptores />} />
          {/* La consulta «El ejercicio»: no está en el menú; se entra con el enlace personal */}
          <Route path="/ejercicio/:clave?" element={<Consulta />} />
          {/* Sección con dos páginas (HDO, 4/12/2026): el resultado de la primera consulta y, en /ley-obliga-y-prohibe, el de la segunda */}
          <Route path="/referentes-de-la-industria/:seccion?" element={<Referentes />} />
          {/* Para que un medio muestre las respuestas en su propia página (HDO, 4/12/2026): sin menú ni pie */}
          <Route path="/insertar/referentes/:cual" element={<ReferentesInsertado />} />
          <Route path="/tutoriales" element={<Tutoriales />} />
          <Route path="/acerca-de" element={<AcercaDe />} />
          <Route path="/export-grafico/:id" element={<ExportGrafico />} />
        </Routes>
      </Suspense>
      <SoloSitio>
      <footer className="site-footer">
        <div className="container">
          {/* Área reservada, de uso interno (HDO, 27/11/2026). El acceso está en dos lugares, los dos pedidos
              por HDO ese día: el último ítem del menú (Nav.jsx) y este botón, lo primero del pie (como enlace
              chico al final no se veía). El contenido lo cuida el servidor. */}
          <Link to="/suscriptores" className="pie-suscriptores">
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path fill="currentColor" d="M8 1a3.5 3.5 0 0 0-3.5 3.5V6H4a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 4 15h8a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 12 6h-.5V4.5A3.5 3.5 0 0 0 8 1zm2 5H6V4.5a2 2 0 1 1 4 0V6z" />
            </svg>
            Área de suscriptores
          </Link>
          <p>
            Market Analysis, Dashboards and Data Viz by HDO -{' '}
            <strong>
              <a href="https://www.explorarg.com" target="_blank" rel="noopener noreferrer">
                Explorarg
              </a>
            </strong>{' '}
            Copyright © 2022 · Datos agregados de reportes mensuales de la Secretaría de
            Energía · Actualizado con datos hasta {fmt.monthShort(mercadoData.ultimo_mes)}.
          </p>
          <p className="muted">
            El tablero refleja la posición editorial de explorarg sobre el mercado de biodiesel
            en Argentina. Las opiniones son del autor; los datos están verificados contra
            fuentes oficiales.
          </p>
        </div>
      </footer>
      </SoloSitio>
      </BrowserRouter>
    </ThemeProvider>
  );
}
