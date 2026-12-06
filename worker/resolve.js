// Cloudflare Worker: turns a short Google Maps link (maps.app.goo.gl/...) into the full URL.
// Only follows redirects for Google short-link hosts, so it can't be used as a general proxy.
const ALLOWED_SHORT = /^(maps\.app\.goo\.gl|goo\.gl|g\.co)$/;
const ALLOWED_ORIGINS = ['https://rocio-diestra.github.io'];
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    'Content-Type': 'application/json',
  };
}
export default {
  async fetch(req) {
    const h = cors(req);
    if (req.method === 'OPTIONS') return new Response(null, {headers: {...h, 'Access-Control-Allow-Methods': 'GET'}});
    const u = new URL(req.url).searchParams.get('u');
    let cur;
    try { cur = new URL(u); } catch (e) { return new Response(JSON.stringify({error: 'bad url'}), {status: 400, headers: h}); }
    if (cur.protocol !== 'https:' || !ALLOWED_SHORT.test(cur.hostname))
      return new Response(JSON.stringify({error: 'not a Google short link'}), {status: 400, headers: h});
    for (let hop = 0; hop < 6; hop++) {
      // Google sometimes bounces through a consent page that carries the real target in ?continue=
      if (cur.hostname === 'consent.google.com' && cur.searchParams.get('continue')) {
        cur = new URL(cur.searchParams.get('continue'));
        continue;
      }
      if (/(^|\.)google\.[a-z.]+$/.test(cur.hostname) && cur.pathname.startsWith('/maps') && !ALLOWED_SHORT.test(cur.hostname))
        return new Response(JSON.stringify({url: cur.toString()}), {headers: h});
      const r = await fetch(cur.toString(), {redirect: 'manual', headers: {'User-Agent': UA, 'Accept-Language': 'en'}});
      const loc = r.headers.get('Location');
      if (!loc) return new Response(JSON.stringify({url: cur.toString()}), {headers: h});
      cur = new URL(loc, cur);
    }
    return new Response(JSON.stringify({error: 'too many redirects'}), {status: 502, headers: h});
  },
};
