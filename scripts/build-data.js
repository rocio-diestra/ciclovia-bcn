// Downloads street + Bicing data once and writes static JSON for the app.
// Usage: node scripts/build-data.js
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const core = html.split('/*CORE-START*/')[1].split('/*CORE-END*/')[0];
const {BBOX, KEEP_TAGS} = new Function(core + ';return {BBOX,KEEP_TAGS};')();
const BB = `${BBOX.s},${BBOX.w},${BBOX.n},${BBOX.e}`;
const H = {'User-Agent': 'ciclovia-bcn-dev/1.0', 'Accept': '*/*'};
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

async function overpass(q) {
  let last;
  for (const u of OVERPASS) {
    try {
      const r = await fetch(u, {method: 'POST', headers: {...H, 'Content-Type': 'application/x-www-form-urlencoded'}, body: 'data=' + encodeURIComponent(q)});
      if (!r.ok) throw new Error(u + ' HTTP ' + r.status);
      return await r.json();
    } catch (e) { last = e; console.error('  ', e.message); }
  }
  throw last;
}
function slim(w) {
  const t = {}; for (const k of KEEP_TAGS) if (w.tags && w.tags[k] !== undefined) t[k] = w.tags[k];
  const g = []; for (const p of w.geometry) g.push(+p.lat.toFixed(6), +p.lon.toFixed(6));
  return {t, n: w.nodes, g};
}
(async () => {
  console.log('Overpass streets…');
  const q = `[out:json][timeout:180];(way["highway"="cycleway"](${BB});way["highway"="path"]["bicycle"~"^(designated|yes)$"](${BB});way["highway"~"^(living_street|residential|unclassified|tertiary|tertiary_link|secondary|secondary_link|primary|primary_link)$"](${BB}););out body geom;`;
  const j = await overpass(q);
  const elements = j.elements.filter(w => w.geometry && w.nodes).map(slim);
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'osm.json'), JSON.stringify({ts: Date.now(), elements}));
  console.log('  ways:', elements.length);

  console.log('Bicing GBFS…');
  const info = (await (await fetch('https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/station_information', {headers: H})).json()).data.stations;
  const list = info.map(s => ({id: 'g' + s.station_id, name: s.name, lat: s.lat, lon: s.lon}))
    .filter(s => s.lat >= BBOX.s && s.lat <= BBOX.n && s.lon >= BBOX.w && s.lon <= BBOX.e);
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'stations.json'), JSON.stringify({ts: Date.now(), list}));
  console.log('  stations:', list.length);
})().catch(e => { console.error('FAILED', e); process.exit(1); });
