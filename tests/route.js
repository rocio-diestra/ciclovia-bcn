// Usage: node tests/route.js "<from>" "<to>"   (geocodes with Nominatim, routes on data/osm.json)
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=html.split('/*CORE-START*/')[1].split('/*CORE-END*/')[0];
const C=new Function(core+';return {LVL,BBOX,SPEED_KMH,dist,buildGraph,snap,astar,summarize,routePoints,buildSteps,nearestStations};')();
const H={'User-Agent':'ciclovia-bcn-dev/1.0'};
async function geo(q){
  const {BBOX:B}=C;
  const u=`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=es&viewbox=${B.w},${B.n},${B.e},${B.s}&bounded=1&q=${encodeURIComponent(q)}`;
  const r=await (await fetch(u,{headers:H})).json(); return r;
}
(async()=>{
  const [,, qa, qb]=process.argv;
  const [ra,rb]=[await geo(qa),await new Promise(r=>setTimeout(r,1100)).then(()=>geo(qb))];
  console.log('A candidates:',ra.map(x=>x.display_name.split(',').slice(0,4).join(',')));
  console.log('B candidates:',rb.map(x=>x.display_name.split(',').slice(0,4).join(',')));
  const A={lat:+ra[0].lat,lng:+ra[0].lon},B={lat:+rb[0].lat,lng:+rb[0].lon};
  let t=Date.now(); const rec=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','osm.json')));
  const G=C.buildGraph(rec.elements); console.log(`graph ${G.N} nodes ${G.E} edges, built in ${Date.now()-t} ms`);
  const st=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','stations.json'))).list;
  const picks=C.nearestStations(st,A.lat,A.lng,3), drops=C.nearestStations(st,B.lat,B.lng,3);
  console.log('pickup options:',picks.map(p=>`${p.st.name} ${Math.round(p.d)}m`));
  console.log('drop options:',drops.map(p=>`${p.st.name} ${Math.round(p.d)}m`));
  function route(a,b,label){
    const s=C.snap(G,a.lat,a.lng),e=C.snap(G,b.lat,b.lng); t=Date.now();
    const edges=C.astar(G,s.node,e.node); if(!edges||!edges.length){console.log(label,'NO ROUTE');return;}
    const R=C.summarize(G,edges),P=C.routePoints(G,edges),steps=C.buildSteps(P,'arrive');
    console.log(`\n== ${label}: ${Math.round(R.total)} m, ${Math.round(100*R.segLen/R.total)}% segregated, ${R.gaps.length} gaps (${Math.round(R.gapLen)} m), A* ${Date.now()-t} ms, ~${Math.round(R.total/(C.SPEED_KMH/3.6)/60)} min`);
    R.gaps.forEach((g,i)=>console.log(`  gap ${i+1}: ${g.name} ${Math.round(g.len)} m [${g.lvl}]`));
    steps.forEach(x=>console.log(`  ${String(Math.round(x.at)).padStart(5)} m  ${x.arrow} ${x.text}`));
  }
  route(A,B,'Direct bike A→B');
  const p={lat:picks[0].st.lat,lng:picks[0].st.lon},d={lat:drops[0].st.lat,lng:drops[0].st.lon};
  route(p,d,`Bicing ${picks[0].st.name} → ${drops[0].st.name}`);
})();
