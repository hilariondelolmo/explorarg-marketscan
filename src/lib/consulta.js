// La consulta «El ejercicio» y la página «Referentes de la industria»: lo que comparten las dos páginas.

/**
 * El video del ejercicio en YouTube: solo el identificador (lo que va después de "v=" o de "/shorts/").
 * Mientras esté vacío, en esta Mac se ve la copia local y en el sitio publicado no se muestra ningún video.
 */
export const VIDEO_YOUTUBE = '4D1sC6UfBSY';

/** Dónde está el video para mostrarlo: YouTube si ya se subió; si no, la copia local (solo en desarrollo). */
export function videoDelEjercicio(clave) {
  if (VIDEO_YOUTUBE) return { youtube: `https://www.youtube-nocookie.com/embed/${VIDEO_YOUTUBE}?rel=0&playsinline=1` };
  if (import.meta.env.DEV) return { archivo: `/api/consulta?video=1${clave ? `&clave=${encodeURIComponent(clave)}` : ''}#t=0.1` };
  return null;
}

/**
 * El video de la segunda consulta, «La ley obliga a un corte, pero prohíbe que se cumpla» (HDO, 4/12/2026): igual que
 * el anterior, solo el identificador de YouTube. Vacío hasta que HDO lo suba: mientras tanto, en esta Mac se ve la
 * copia local (video2.mp4 en la carpeta de la consulta) y publicado la consulta va sin video.
 */
export const VIDEO_YOUTUBE_2 = 'mSCHmpoqRlg';

export function videoDeLaSegunda(clave) {
  if (VIDEO_YOUTUBE_2) return { youtube: `https://www.youtube-nocookie.com/embed/${VIDEO_YOUTUBE_2}?rel=0&playsinline=1` };
  if (import.meta.env.DEV) return { archivo: `/api/consulta?video=2${clave ? `&clave=${encodeURIComponent(clave)}` : ''}#t=0.1` };
  return null;
}

/**
 * El mismo corto con el cierre para el público (HDO, 4/12/2026; cierre nuevo del 6/12/2026): termina en "todo: quiénes
 * respondieron, y quiénes no se animaron aún, en explorarg.com. Pueden verlo ahí, o mostrarlo en su propio sitio". Es el
 * que va en la página de resultados de la segunda consulta (Referentes); el de la página personal de cada referente
 * (VIDEO_YOUTUBE_2) cierra mandando a las preguntas.
 */
export const VIDEO_YOUTUBE_2_PUBLICO = 'Mg-gOLhy_uE';

export function videoPublicoDeLaSegunda() {
  if (VIDEO_YOUTUBE_2_PUBLICO) return { youtube: `https://www.youtube-nocookie.com/embed/${VIDEO_YOUTUBE_2_PUBLICO}?rel=0&playsinline=1` };
  return videoDeLaSegunda();
}
