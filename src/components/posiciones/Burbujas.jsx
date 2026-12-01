import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Las burbujas de "Quién dice qué" (/suscriptores/posiciones): una por persona, agrupadas por postura o por
 * sector. Cada burbuja es un enlace a la página de esa persona.
 *
 * Las posiciones las calcula una simulación chica, sin librerías: cada burbuja es atraída al centro
 * de su grupo y empuja a las que pisa. La simulación corre entera de una vez y deja el lugar final de
 * cada burbuja; lo que se ve moverse (al entrar y al reagrupar) es la transición de CSS del `transform`,
 * que se pone directo en el DOM. Con "reducir movimiento" activado en el sistema, o con la pestaña en
 * segundo plano, las burbujas aparecen ya en su lugar.
 */
const ROTULO = 50; // alto que ocupa el título de cada grupo, arriba de sus burbujas
const AIRE = 9; // lugar para el apellido que va debajo de cada burbuja

export const iniciales = (nombre) => {
  const p = nombre.split(' ').filter(Boolean);
  return (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

/* Reparte el ancho en filas de hasta `cols` grupos. Dentro de una fila el ancho de cada grupo es
   proporcional al lugar que ocupan sus burbujas (con un mínimo, para que entre el título): así un grupo
   de 37 personas y uno de 5 quedan a la misma altura en vez de armar una columna larguísima. */
function filas(ancho, grupos, nodos) {
  const cols = ancho >= 900 ? Math.min(grupos.length, 4) : ancho >= 560 ? Math.min(grupos.length, 2) : 1;
  const out = [];
  for (let f = 0; f * cols < grupos.length; f += 1) {
    const fila = grupos.slice(f * cols, (f + 1) * cols);
    const areas = fila.map((g) => nodos.filter((n) => n.g === g.id).reduce((a, n) => a + Math.PI * (n.r + AIRE) ** 2, 0));
    const minimo = Math.min(170, ancho / fila.length);
    const libre = ancho - minimo * fila.length;
    const total = areas.reduce((a, b) => a + b, 0) || 1;
    let x0 = 0;
    out.push(fila.map((g, c) => {
      const w = minimo + (libre * areas[c]) / total;
      const caja = { id: g.id, x0, x1: x0 + w, x: x0 + w / 2, top: 0, y: ROTULO + Math.sqrt(areas[c] / Math.PI) };
      x0 += w;
      return caja;
    }));
  }
  return out;
}

function separar(nodos, cajas) {
  for (let i = 0; i < nodos.length; i += 1) {
    for (let j = i + 1; j < nodos.length; j += 1) {
      const a = nodos[i];
      const b = nodos[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      const min = a.r + b.r + AIRE * 2;
      if (d >= min) continue;
      if (d < 0.01) { dx = 0.5 - ((i * 7 + j * 3) % 10) / 10; dy = 0.5; d = Math.hypot(dx, dy); }
      const o = (min - d) / 2;
      a.x -= (dx / d) * o; a.y -= (dy / d) * o;
      b.x += (dx / d) * o; b.y += (dy / d) * o;
    }
  }
  for (const n of nodos) {
    const c = cajas.get(n.g);
    n.x = Math.min(Math.max(n.x, c.x0 + n.r + 12), c.x1 - n.r - 12);
    n.y = Math.max(n.y, c.top + ROTULO + n.r);
  }
}

/* Simula una fila: cada burbuja va hacia el centro de su grupo y empuja a las que pisa. Devuelve el alto que
   terminó ocupando la fila, con cada grupo arrimado a su título. Siempre arranca del mismo anillo, así el
   resultado depende solo del ancho y de cómo se agrupa. */
function simularFila(nodos, fila) {
  const cajas = new Map(fila.map((c) => [c.id, c]));
  for (const n of nodos) {
    const c = cajas.get(n.g);
    const ang = n.i * 2.399963;
    const rad = 14 * Math.sqrt(n.i + 1);
    n.x = c.x + Math.cos(ang) * rad;
    n.y = c.y + Math.sin(ang) * rad;
    n.vx = 0;
    n.vy = 0;
  }
  for (let k = 0; k < 600; k += 1) {
    for (const n of nodos) {
      const c = cajas.get(n.g);
      n.vx = (n.vx + (c.x - n.x) * 0.02) * 0.82;
      n.vy = (n.vy + (c.y - n.y) * 0.02) * 0.82;
      n.x += n.vx;
      n.y += n.vy;
    }
    separar(nodos, cajas);
    separar(nodos, cajas);
  }
  for (let k = 0; k < 120; k += 1) separar(nodos, cajas); // sin atracción: lo que quede pisado se termina de separar
  let alto = 0;
  for (const c of fila) {
    const suyos = nodos.filter((n) => n.g === c.id);
    if (!suyos.length) continue;
    const sube = Math.min(...suyos.map((n) => n.y - n.r)) - (ROTULO + 8);
    for (const n of suyos) n.y -= sube;
    alto = Math.max(alto, Math.max(...suyos.map((n) => n.y + n.r)));
  }
  return alto + 34; // el apellido de la última fila de burbujas y un poco de aire
}

export default function Burbujas({ personas, grupos, grupoDe, colorDe, apagada, rotuloDe, raiz }) {
  const cont = useRef(null);
  const els = useRef(new Map());
  const pos = useRef(new Map()); // posición de cada persona, para que al reagrupar salgan de donde estaban
  const [ancho, setAncho] = useState(0);
  const [alto, setAlto] = useState(420);
  const [cajas, setCajas] = useState(new Map());
  const [activa, setActiva] = useState(null);

  useLayoutEffect(() => {
    const el = cont.current;
    const medir = () => setAncho(el.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const base = ancho < 560 ? 20 : ancho < 900 ? 24 : 28;
  const radio = (p) => base + Math.min(p.declaraciones.length - 1, 4) * 3;
  const presentes = useMemo(() => grupos.filter((g) => personas.some((p) => grupoDe(p) === g.id)), [grupos, personas, grupoDe]);

  useEffect(() => {
    if (!ancho) return undefined;
    const nodos = personas.map((p, i) => ({ id: p.id, g: grupoDe(p), r: radio(p), i, x: 0, y: 0, vx: 0, vy: 0 }));
    const cajasNuevas = new Map();
    let top = 0;
    for (const fila of filas(ancho, presentes, nodos)) {
      const suyos = nodos.filter((n) => fila.some((c) => c.id === n.g));
      const altoFila = simularFila(suyos, fila);
      for (const n of suyos) n.y += top;
      for (const c of fila) cajasNuevas.set(c.id, { ...c, top });
      top += altoFila;
    }
    const colocar = (donde) => {
      for (const n of nodos) {
        const el = els.current.get(n.id);
        const q = donde(n);
        if (el) el.style.transform = `translate(${(q.x - n.r).toFixed(1)}px, ${(q.y - n.r).toFixed(1)}px)`;
      }
    };
    const final = (n) => n;
    // La primera vez salen todas del centro de su grupo; después, de donde estaban. El movimiento que se ve
    // es la transición de CSS hasta el lugar final.
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.visibilityState === 'hidden';
    const primera = pos.current.size === 0;
    for (const n of nodos) pos.current.set(n.id, { x: n.x, y: n.y });
    setCajas(cajasNuevas);
    setAlto(top);
    cont.current.classList.toggle('sin-animar', quieto || primera);
    if (quieto || !primera) {
      colocar(final);
      return undefined;
    }
    colocar((n) => { const c = cajasNuevas.get(n.g); return { x: c.x, y: c.top + ROTULO + 70 }; });
    // Un cuadro después, ya con la transición encendida. El reloj es el respaldo: en una pestaña en segundo
    // plano el navegador no entrega cuadros, y sin él las burbujas quedarían amontonadas en el centro.
    let llegaron = false;
    const llegar = () => {
      if (llegaron) return;
      llegaron = true;
      cont.current?.classList.remove('sin-animar');
      colocar(final);
    };
    const raf = requestAnimationFrame(llegar);
    const reloj = setTimeout(llegar, 200);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(reloj);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancho, personas, presentes, grupoDe]);

  const persona = activa && personas.find((p) => p.id === activa);
  const donde = persona && pos.current.get(persona.id);
  const anchoFicha = Math.min(320, ancho - 16);

  return (
    <div className="pos-burbujas" ref={cont} style={{ height: alto }}>
      {presentes.map((g) => {
        const c = cajas.get(g.id);
        if (!c) return null;
        const n = personas.filter((p) => grupoDe(p) === g.id).length;
        return (
          <div key={g.id} className="pos-grupo-rotulo" style={{ left: c.x0, width: c.x1 - c.x0, top: c.top }}>
            <b>{g.label}</b>
            <span>{n} {n === 1 ? 'persona' : 'personas'}</span>
          </div>
        );
      })}
      {personas.map((p, i) => {
        const r = radio(p);
        return (
          <Link
            key={p.id}
            to={`${raiz}/${p.id}`}
            ref={(el) => { if (el) els.current.set(p.id, el); else els.current.delete(p.id); }}
            className={`pos-burbuja ${apagada(p) ? 'apagada' : ''} ${activa === p.id ? 'activa' : ''}`}
            style={{ width: r * 2, height: r * 2, '--c': colorDe(p), '--i': i % 11 }}
            aria-label={`${p.nombre}, ${p.cargo}. ${rotuloDe(p)}`}
            onMouseEnter={() => setActiva(p.id)}
            onMouseLeave={() => setActiva((a) => (a === p.id ? null : a))}
            onFocus={() => setActiva(p.id)}
            onBlur={() => setActiva((a) => (a === p.id ? null : a))}
          >
            <span className="pos-cara" style={{ fontSize: Math.round(r * 0.52) }}>
              {p.foto ? <img src={p.foto} alt="" /> : iniciales(p.nombre)}
            </span>
            <span className="pos-apellido">{p.corto}</span>
          </Link>
        );
      })}
      {persona && donde && (
        <div
          className="pos-ficha"
          role="status"
          style={{
            width: anchoFicha,
            left: Math.min(Math.max(donde.x - anchoFicha / 2, 8), ancho - anchoFicha - 8),
            ...(donde.y > alto - 190 ? { bottom: alto - donde.y + radio(persona) + 10 } : { top: donde.y + radio(persona) + 22 }),
          }}
        >
          <b>{persona.nombre}</b>
          <span className="pos-ficha-cargo">{persona.cargo}</span>
          <span className="pos-ficha-postura">{rotuloDe(persona)}</span>
          <p>{persona.frase ? `«${persona.frase.texto}»` : persona.resumen}</p>
          <span className="pos-ficha-entrar">Tocá para ver su página →</span>
        </div>
      )}
    </div>
  );
}
