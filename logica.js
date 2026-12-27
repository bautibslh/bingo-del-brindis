// Reglas puras (sin pantalla): se pueden probar con Node.
const CASILLAS = 16;
function azar(texto) { // generador con semilla: el mismo código da siempre lo mismo
  let h = 2166136261;
  for (const c of String(texto)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mezclar(lista, r = Math.random) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Reparte como un mazo de cartas: así todas las canciones aparecen más o menos igual.
function generarCartones(codigo, cantidad, total) {
  const r = azar('cartones:' + codigo);
  const ids = [...Array(total).keys()];
  let mazo = [];
  return Array.from({ length: cantidad }, () => {
    const carton = [];
    while (carton.length < CASILLAS) {
      if (!mazo.length) mazo = mezclar(ids, r);
      let i = mazo.findIndex(x => !carton.includes(x));
      if (i < 0) { mazo = mazo.concat(mezclar(ids, r)); continue; }
      carton.push(mazo.splice(i, 1)[0]);
    }
    return carton;
  });
}
function tieneLinea(marcadas) { // marcadas: 16 booleanos
  const lineas = [];
  for (let i = 0; i < 4; i++) lineas.push([0, 1, 2, 3].map(j => i * 4 + j), [0, 1, 2, 3].map(j => j * 4 + i));
  lineas.push([0, 5, 10, 15], [3, 6, 9, 12]);
  return lineas.some(l => l.every(i => marcadas[i]));
}
if (typeof module !== 'undefined') module.exports = { CASILLAS, azar, mezclar, generarCartones, tieneLinea };
