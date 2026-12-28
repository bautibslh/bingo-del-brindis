const $ = s => document.querySelector(s);
const DEBUG = new URLSearchParams(location.search).has('debug');
const PREFIJO = DEBUG ? 'brindis-prueba:' : 'brindis:'; // el modo debug no toca tu partida
const guardar = (k, v) => { try { localStorage.setItem(PREFIJO + k, JSON.stringify(v)); } catch {} };
const leer = k => { try { return JSON.parse(localStorage.getItem(PREFIJO + k)); } catch { return null; } };
let SEGUNDOS = 60;

// ---------- Reproductor de YouTube ----------
const apiLista = new Promise(ok => {
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  document.head.append(s);
});

function crearReproductor(caja, alTerminar) {
  caja.innerHTML = '<div class="video"><div></div><div class="tapa">🎶 ¿Qué suena?</div></div><div class="barra"><i></i></div>';
  const hueco = caja.querySelector('.video>div'), tapa = caja.querySelector('.tapa'), barra = caja.querySelector('i');
  let yt, listo, cancion, intento = 0, inicio = 0, activo = false, oculto = false, caidos = 0;

  const cargar = () => {
    inicio = Math.max(0, Math.min(45, cancion.dur - SEGUNDOS - 10)); // arranca cerca del estribillo
    yt.loadVideoById({ videoId: cancion.videos[intento], startSeconds: inicio });
  };
  const preparar = async () => {
    await apiLista;
    if (!listo) listo = new Promise(ok => {
      yt = new YT.Player(hueco, {
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, fs: 0 },
        events: {
          onReady: ok,
          onError: () => { // video caído o bloqueado: pruebo el repuesto y si no, salto
            if (++intento < cancion.videos.length) cargar();
            else if (++caidos < 5) { activo = false; alTerminar(true); }
            else { activo = false; alert('YouTube no está reproduciendo. Revisá la conexión o abrí el juego desde el link publicado.'); }
          },
          onStateChange: e => { if (e.data === YT.PlayerState.ENDED && activo) { activo = false; alTerminar(); } }
        }
      });
    });
    return listo;
  };
  setInterval(() => {
    if (!yt || !yt.getCurrentTime || !activo) return;
    const sonando = yt.getPlayerState() === 1;
    const t = Math.max(0, yt.getCurrentTime() - inicio);
    if (sonando && t > 2) caidos = 0;
    // Los primeros 6 s (y en pausa) YouTube muestra el título: se tapa.
    tapa.hidden = !oculto && sonando && t > 6;
    tapa.style.display = tapa.hidden ? 'none' : '';
    barra.style.width = Math.min(100, t / SEGUNDOS * 100) + '%';
    if (sonando && t >= SEGUNDOS) { activo = false; alTerminar(); }
  }, 250);

  return {
    async poner(c) { await preparar(); cancion = c; intento = 0; activo = true; tapa.style.display = ''; cargar(); },
    pausa() { yt?.pauseVideo?.(); if (yt) tapa.style.display = ''; },
    seguir() { yt?.playVideo?.(); },
    parar() { activo = false; yt?.stopVideo?.(); tapa.style.display = ''; barra.style.width = '0'; },
    ocultar(v) { oculto = v; if (v) tapa.style.display = ''; }
  };
}

const nombre = c => `${c.titulo} — ${c.artista}`;
const celda = c => `<span>${c.titulo}</span><small>${c.artista}</small>`;

// ---------- Navegación ----------
const pausas = [];
function ir(id) {
  pausas.forEach(p => p());
  for (const s of document.querySelectorAll('main section')) s.hidden = s.id !== id;
  for (const b of document.querySelectorAll('nav button')) b.classList.toggle('on', b.dataset.ir === id);
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => ir(b.dataset.ir));

let codigo = leer('codigo') || String(1000 + Math.floor(Math.random() * 9000));
guardar('codigo', codigo);

// ---------- DJ ----------
{
  let dj = leer('dj2');
  const nueva = () => ({ orden: mezclar(CANCIONES.map(c => c.id)), pos: -1 });
  if (!dj || dj.orden.length !== CANCIONES.length) dj = nueva();
  let estado = 'parado';
  const rep = crearReproductor($('#djVideo'), () => siguiente());
  const actual = () => CANCIONES[dj.orden[dj.pos]];
  const pintar = () => {
    $('#djPlay').textContent = estado === 'sonando' ? '⏸ Pausa' : dj.pos < 0 ? '▶ Empezar' : '▶ Seguir';
    $('#djInfo').textContent = dj.pos < 0 ? `${CANCIONES.length} canciones listas` : `Canción ${dj.pos + 1} de ${CANCIONES.length}`;
    $('#djHistorial').innerHTML = dj.orden.slice(0, dj.pos + 1).map(i => `<li>${nombre(CANCIONES[i])}</li>`).join('');
    $('#djResultado').innerHTML = '';
    pintarDebug(actual());
  };
  const poner = () => { estado = 'sonando'; guardar('dj2', dj); rep.poner(actual()); pintar(); };
  const siguiente = () => {
    if (dj.pos >= CANCIONES.length - 1) { estado = 'parado'; rep.parar(); pintar(); $('#djInfo').textContent = '🎆 ¡Sonaron todas!'; return; }
    dj.pos++; poner();
  };
  pausas.push(() => { if (estado === 'sonando') { estado = 'pausa'; rep.pausa(); pintar(); } });
  $('#djPlay').onclick = () => {
    if (estado === 'sonando') { estado = 'pausa'; rep.pausa(); pintar(); }
    else if (estado === 'pausa') { estado = 'sonando'; rep.seguir(); pintar(); }
    else if (dj.pos < 0) siguiente(); else poner();
  };
  $('#djSig').onclick = siguiente;
  $('#djRevelar').onclick = () => { if (dj.pos >= 0) $('#djInfo').textContent = '👉 ' + nombre(actual()); };
  $('#djNueva').onclick = () => {
    if (dj.pos >= 0 && !confirm('¿Arrancar de cero? Se borra lo que ya sonó.')) return;
    dj = nueva(); estado = 'parado'; rep.parar(); guardar('dj2', dj); pintar();
  };
  $('#djOcultar').onchange = e => rep.ocultar(e.target.checked);
  $('#djVerif').onclick = () => {
    const n = Math.floor(+$('#djNum').value);
    if (!(n >= 1 && n <= 100)) return;
    const carton = generarCartones(codigo, n, CANCIONES.length)[n - 1];
    const sonaron = new Set(dj.orden.slice(0, dj.pos + 1));
    const ok = carton.map(i => sonaron.has(i));
    const faltan = ok.filter(x => !x).length;
    $('#djResultado').innerHTML = `<p class="resultado">${!faltan ? '🎉 ¡BINGO VÁLIDO!' : tieneLinea(ok) ? `📏 Tiene LÍNEA (faltan ${faltan} para bingo)` : `❌ Todavía no: faltan ${faltan}`}</p>
      <div class="carton">${carton.map((i, k) => `<div class="${ok[k] ? 'marcada' : 'mal'}">${celda(CANCIONES[i])}</div>`).join('')}</div>`;
  };
  pintar();
}

// ---------- Cartones ----------
const TEMAS = [
  { clase: 't-oro', icono: '🥂', lema: '¡Salud y feliz año!', sello: ['✦', '✧'] },
  { clase: 't-noche', icono: '🎆', lema: 'Noche de fuegos', sello: ['★', '✺'] },
  { clase: 't-fiesta', icono: '🎉', lema: '¡Que no pare la fiesta!', sello: ['●', '▲', '■'] },
  { clase: 't-verano', icono: '🍉', lema: 'Año nuevo en la pileta', sello: ['☀', '〰'] },
  { clase: 't-navidad', icono: '🎄', lema: 'Sobremesa con pan dulce', sello: ['❄', '✶'] },
  { clase: 't-pena', icono: '🪗', lema: 'Peña hasta las doce', sello: ['◆', '❖'] },
];
{
  const pintar = () => {
    const n = Math.max(1, Math.min(100, Math.floor(+$('#cCant').value) || 1));
    const cartones = generarCartones(codigo, n, CANCIONES.length);
    let html = '';
    for (let h = 0; h < n; h += 4) html += '<div class="hoja">' + cartones.slice(h, h + 4).map((c, k) => {
      const num = h + k + 1, t = TEMAS[(num - 1) % TEMAS.length];
      return `<div class="imp ${t.clase}"><div class="titulo"><span>${t.icono}</span><h4>El Bingo del Brindis<small>${t.lema}</small></h4><b>N.º ${num}</b></div>
        <div class="grilla">${c.map((i, j) => `<div><i>${t.sello[j % t.sello.length]}</i>${celda(CANCIONES[i])}</div>`).join('')}</div>
        <p>Fiesta ${esc(codigo)} · Línea: 5 de una fila · Bingo: las 10</p></div>`;
    }).join('') + '</div>';
    $('#hojas').innerHTML = html;
  };
  const esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  for (const id of ['#cCodigo', '#djCodigo']) {
    $(id).value = codigo;
    $(id).onchange = e => {
      codigo = e.target.value.trim().toUpperCase() || codigo;
      guardar('codigo', codigo);
      $('#cCodigo').value = $('#djCodigo').value = codigo;
      $('#djResultado').innerHTML = '';
      pintar();
    };
  }
  $('#cCant').onchange = pintar;
  $('#cImprimir').onclick = () => print();
  pintar();
}

// ---------- Versión virtual (vos contra la Tía Marta) ----------
{
  let p, trabado = false;
  const rep = crearReproductor($('#vVideo'), () => siguiente());
  const nuevo = () => {
    const [mio, tia] = generarCartones(Math.random(), 2, CANCIONES.length);
    p = { mio, tia, orden: mezclar(CANCIONES.map(c => c.id)), pos: -1, marcadas: Array(CASILLAS).fill(false), tiaM: 0, tiene: new Set(), estado: 'parado', linea: false };
    rep.parar(); pintar('Cuando quieras, dale a Jugar.');
  };
  const pintar = msg => {
    $('#vCarton').innerHTML = p.mio.map((i, k) => `<button data-k="${k}" class="${p.marcadas[k] ? 'marcada' : ''}">${celda(CANCIONES[i])}</button>`).join('');
    const marcas = `Vos ${p.marcadas.filter(Boolean).length}/${CASILLAS} · Tía Marta ${p.tiaM}/${CASILLAS}`;
    $('#vInfo').textContent = msg ? `${msg}  (${marcas})` : marcas;
    $('#vPlay').textContent = p.estado === 'sonando' ? '⏭ Siguiente tema' : p.estado === 'pausa' ? '▶ Seguir' : '▶ Jugar';
    pintarDebug(p.pos >= 0 ? CANCIONES[p.orden[p.pos]] : null);
  };
  const fin = msg => { p.estado = 'fin'; rep.parar(); pintar(msg); };
  const tiaMarca = () => { // la tía se sabe todos los temas: para ganarle no se te puede escapar ninguno
    const id = p.orden[p.pos];
    if (p.pos >= 0 && p.tia.includes(id) && !p.tiene.has(id)) { p.tiene.add(id); p.tiaM++; }
  };
  const siguiente = () => {
    if (p.estado === 'fin') return;
    tiaMarca();
    if (p.tiaM === CASILLAS) return fin('👵 ¡La Tía Marta cantó BINGO! Perdiste.');
    if (p.pos >= CANCIONES.length - 1) return fin('Se terminó la música: empate con sabor a sidra.');
    p.pos++; p.estado = 'sonando'; rep.poner(CANCIONES[p.orden[p.pos]]); pintar('🎶 Sonando…');
  };
  $('#vPlay').onclick = () => {
    if (p.estado === 'fin') { nuevo(); siguiente(); }
    else if (p.estado === 'pausa') { p.estado = 'sonando'; rep.seguir(); pintar(); }
    else siguiente();
  };
  $('#vNueva').onclick = nuevo;
  $('#vCarton').onclick = e => {
    const b = e.target.closest('button');
    if (!b || p.estado !== 'sonando' || trabado) return;
    const k = +b.dataset.k;
    if (p.marcadas[k]) return;
    if (p.mio[k] !== p.orden[p.pos]) {
      trabado = true; b.classList.add('mal'); $('#vInfo').textContent = '🙈 Esa no es. Trabado 5 segundos…';
      setTimeout(() => { trabado = false; b.classList.remove('mal'); }, 5000);
      return;
    }
    p.marcadas[k] = true;
    if (p.marcadas.every(Boolean)) return fin('🎉 ¡BINGO! Le ganaste a la tía.');
    const linea = !p.linea && tieneLinea(p.marcadas);
    if (linea) p.linea = true;
    pintar(linea ? '📏 ¡LÍNEA!' : '✅ ¡Bien!');
  };
  pausas.push(() => { if (p?.estado === 'sonando') { p.estado = 'pausa'; rep.pausa(); pintar(); } });
  nuevo();
  window.completarCarton = () => { p.marcadas = p.marcadas.map((_, i) => i > 0); pintar('debug: te falta solo la primera'); };
}

// ---------- Lista ----------
{
  const generos = [...new Set(CANCIONES.map(c => c.genero))];
  $('#listado').innerHTML = generos.map(g => `<h3>${g}</h3>` + CANCIONES.filter(c => c.genero === g).map(c => `<div>${nombre(c)}</div>`).join('')).join('');
  // YouTube admite hasta 50 videos por link
  const ids = mezclar(CANCIONES.map(c => c.videos[0]));
  $('#linksYT').innerHTML = [ids.slice(0, 39), ids.slice(39)].map((t, i) =>
    `<a class="boton" target="_blank" rel="noopener" href="https://www.youtube.com/watch_videos?video_ids=${t.join(',')}">▶ Parte ${i + 1} (${t.length} temas)</a>`).join('');
}

// ---------- Ayudas de debug (?debug en la dirección) ----------
function pintarDebug(c) {
  if (!DEBUG) return;
  const d = $('#debug');
  d.hidden = false;
  d.innerHTML = `DEBUG · ${SEGUNDOS}s por tema<br>${c ? nombre(c) + ' · ' + c.videos[0] : 'sin tema'}<br><button id="d10">10 s / 60 s</button> <button id="dCasi">casi gano</button> <button id="dReset">borrar prueba</button>`;
  $('#d10').onclick = () => { SEGUNDOS = SEGUNDOS === 60 ? 10 : 60; pintarDebug(c); };
  $('#dCasi').onclick = () => window.completarCarton();
  $('#dReset').onclick = () => { Object.keys(localStorage).filter(k => k.startsWith(PREFIJO)).forEach(k => localStorage.removeItem(k)); location.reload(); };
}
pintarDebug();
ir('inicio');
