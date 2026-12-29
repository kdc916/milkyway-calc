// JMA full-disk thermal infrared tiles are timestamped in UTC. Probe the
// map centre to avoid presenting a guessed timestamp as a received image.
function installSatellite(map) {
  const base = 'https://www.jma.go.jp/bosai/himawari/data/satimg/';
  const check=document.getElementById('satellite-toggle');
  const opacity=document.getElementById('sat-opacity');
  const lag=document.getElementById('sat-lag');
  const status=document.getElementById('sat-status');
  const badge=document.getElementById('sat-badge');
  let layer, timer, revision=0;
  function report(message) {
    status.textContent=message;
    badge.textContent=message;
    badge.hidden=!check.checked;
  }
  function probe(url) {
    return new Promise(resolve=>{
      const img=new Image();
      const timeout=setTimeout(()=>resolve(false),3500);
      img.onload=()=>{ clearTimeout(timeout); resolve(true); };
      img.onerror=()=>{ clearTimeout(timeout); resolve(false); };
      img.referrerPolicy='no-referrer';
      img.src=url;
    });
  }
  async function refresh() {
    const id=++revision;
    clearTimeout(timer);
    if (layer) { map.removeLayer(layer); layer=null; }
    if (!check.checked) { report('위성 영상 꺼짐'); return; }
    timer=setTimeout(refresh,600000);
    const center=map.getCenter().wrap();
    const offset=(center.lng-140.7)*Math.PI/180;
    if (Math.cos(center.lat*Math.PI/180)*Math.cos(offset)<0.16) {
      report('히마와리 촬영 범위 밖'); return;
    }
    report('최근 적외 영상 확인 중…');
    const tile=map.project(center,5).divideBy(256).floor();
    const now=Math.floor(Date.now()/600000)*600000;
    for (const delay of [10,20,30,40,50,60]) {
      const ms=now-(delay+Number(lag.value))*60000;
      const stamp=new Date(ms).toISOString().replace(/\D/g,'').slice(0,14);
      const root=`${base}${stamp}/fd/${stamp}/B13/TBB/`;
      const ok=await probe(root+`5/${tile.x}/${tile.y}.jpg`);
      if (id!==revision) return;
      if (!ok) continue;
      const t=Night.local(ms,'Asia/Seoul');
      const caption=`히마와리 적외 · ${t.date.slice(5)} ${t.clock} KST`;
      layer=L.tileLayer(root+'{z}/{x}/{y}.jpg',{
        attribution:'© JMA Himawari',opacity:Number(opacity.value),zIndex:30,
        minNativeZoom:3,maxNativeZoom:5,maxZoom:19,referrerPolicy:'no-referrer'
      });
      layer.on('tileerror',()=>{ if (id===revision) report(caption+' · 일부 누락'); });
      layer.addTo(map);
      report(caption);
      return;
    }
    report('위성 수신 실패 · 구름 상태 미확인');
  }
  check.onchange=refresh;
  lag.onchange=refresh;
  opacity.oninput=()=>layer?.setOpacity(Number(opacity.value));
  document.getElementById('sat-refresh').onclick=refresh;
  badge.onclick=()=>{ check.checked=false; refresh(); };
  map.on('moveend',()=>{
    if (!check.checked) return;
    const c=map.getCenter().wrap();
    const inside=Math.cos(c.lat*Math.PI/180)*Math.cos((c.lng-140.7)*Math.PI/180)>=0.16;
    if (inside===!!layer) return;
    if (layer || status.textContent.includes('범위 밖')) refresh();
  });
}
