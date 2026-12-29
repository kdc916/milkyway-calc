// The next-night search and the yearly view share one result cache per site.
const Calendar = (() => {
  const $ = id => document.getElementById(id);
  const dialog = $('annual'), limit = $('obs-date').max;
  const results = new Map();
  let worker, generation=0, token, settings, start, onPick, year, queue;
  const pad = n => String(n).padStart(2,'0');

  function cancel() {
    worker?.terminate();
    worker = null;
    generation++;
    if (dialog.open) dialog.close();
    $('open-year').disabled = true;
  }

  function button(item, title) {
    const el = document.createElement('button');
    el.className = 'row-between';
    el.innerHTML = `<b>${title}</b><span>${item.label}</span><strong>${item.score}점</strong>`;
    el.onclick = () => choose(item);
    return el;
  }

  function choose(item) {
    if (dialog.open) dialog.close();
    onPick(item.day,item);
  }

  function refresh() {
    const next = $('next-good');
    const box = $('best-date-box');
    const first = queue.slice(0,30);
    if (!box.dataset.ready && first.every(day=>results.has(day))) {
      box.dataset.ready='1';
      const best = first.map(d=>results.get(d)).filter(r=>r.score>0)
        .sort((a,b)=>b.score-a.score || b.length-a.length).slice(0,3);
      box.replaceChildren(...best.map(r=>button(r,r.day.slice(5).replace('-','/')+' 밤')));
      if (!best.length) box.textContent='30일 안에는 적합한 밤이 없습니다.';
    }
    // Previous scans may contain later nights. Do not skip an unscanned date.
    for (const day of next.firstElementChild ? [] : queue.slice(1)) {
      const item = results.get(day);
      if (!item) break;
      if (item.score) {
        next.replaceChildren(button(item,item.day.slice(2).replaceAll('-','.')+' 밤'));
        break;
      }
    }
    const done = queue.filter(d=>results.has(d)).length;
    if (!next.firstElementChild) next.textContent = done < queue.length ?
      `다음 후보 탐색 중 · ${done}/${queue.length}일` : '검색 범위 내 다음 후보 없음';
    const jump = document.querySelector('#jump-next');
    if (jump) bindJump(jump);
    if (dialog.open) paintYear();
  }

  function bindJump(jump) {
    const ready = $('next-good').firstElementChild;
    jump.disabled = !ready;
    jump.textContent = ready ? '다음 후보 · '+ready.firstChild.textContent : $('next-good').textContent;
    jump.onclick = () => ready?.click();
  }

  function enough() {
    // Avoid computing a whole year on every map tap. The explicit calendar
    // always runs to completion while open.
    return !dialog.open && queue.slice(0,30).every(d=>results.has(d)) &&
      !!$('next-good').firstElementChild;
  }

  function collect(days) {
    worker?.terminate();
    const id=++generation;
    const missing=[...new Set(days)].filter(day=>!results.has(day));
    let remaining=missing.length;
    refresh();
    if (!missing.length || enough()) return;
    function ingest(batch) {
      if (id!==generation) return;
      for (const result of batch) results.set(result.day,result);
      refresh();
      remaining-=batch.length;
      if (enough() || !remaining) {
        worker?.terminate();
        worker=null;
      }
    }
    // Local file previews may block workers. Yield between small batches.
    function fallback() {
      if (id!==generation) return;
      worker?.terminate();
      worker=null;
      function pump() {
        if (id!==generation) return;
        ingest(missing.splice(0,3).map(date=>Night.summary({...settings,date})));
        if (missing.length && !enough()) setTimeout(pump,12);
      }
      setTimeout(pump,0);
    }
    try {
      worker = new Worker('assets/calendar-worker.js');
      worker.onmessage = event => ingest(event.data);
      worker.onerror = fallback;
      worker.postMessage({settings,days:missing});
    } catch { fallback(); }
  }

  function begin(point,options,callback) {
    cancel();
    const key = JSON.stringify(options);
    if (key!==token) { results.clear(); token=key; }
    settings=options;
    start=point.date;
    onPick=callback;
    $('open-year').disabled=false;
    $('next-good').textContent='다음 후보 탐색 중…';
    delete $('best-date-box').dataset.ready;
    $('best-date-box').textContent='30일간의 밤 비교 중…';
    $('year-site').textContent = (point.name || point.lat.toFixed(3)+', '+point.lng.toFixed(3))+
      ' · '+(options.winter?'겨울 반중심':'여름 코어')+' · 최소 '+options.minAlt+'° · '+options.zone;
    queue=Array.from({length:367},(_,i)=>Night.shift(start,i)).filter(d=>d<=limit);
    collect(queue);
  }

  function paintYear() {
    let count=0, total=0, good=0;
    for (const el of $('months').querySelectorAll('button[data-date]')) {
      total++;
      const item=results.get(el.dataset.date);
      if (!item) continue;
      count++;
      if (item.score) good++;
      if (el.dataset.done) continue;
      el.dataset.done='1';
      el.disabled=false;
      el.className = item.score>=75 ? 'excellent' : item.score ? 'possible' : 'none';
      if (item.day===start) el.classList.add('selected');
      el.title = item.day+(item.score ? ` 밤 · ${item.label} · ${item.score}점` : ' · 추천 구간 없음');
      el.setAttribute('aria-label',el.title);
    }
    $('year-progress').textContent=`${count}/${total}일 계산 · 후보 ${good}일`;
  }

  function showYear(y) {
    year=y;
    $('year-name').textContent=year+'년';
    $('year-prev').disabled=year<=1900;
    $('year-next').disabled=year>=2100;
    const days=[];
    const months=$('months');
    months.replaceChildren();
    for (let m=1;m<=12;m++) {
      const first=year+'-'+pad(m)+'-01';
      const offset=new Date(first+'T00:00Z').getUTCDay();
      const last=new Date(Date.UTC(year,m,0)).getUTCDate();
      const section=document.createElement('section');
      section.innerHTML=`<h3>${m}월</h3><div class="month-grid">${[...'일월화수목금토'].map(d=>'<i>'+d+'</i>').join('')}</div>`;
      for (let n=1;n<=last;n++) {
        const day=year+'-'+pad(m)+'-'+pad(n);
        days.push(day);
        const cell=document.createElement('button');
        cell.dataset.date=day;
        cell.textContent=n;
        if (n===1) cell.style.gridColumnStart=offset+1;
        cell.disabled=true;
        cell.onclick=()=>choose(results.get(day));
        section.lastChild.append(cell);
      }
      months.append(section);
    }
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
    collect([...days,...queue]);
  }

  $('open-year').onclick=()=>showYear(Number(start.slice(0,4)));
  $('year-prev').onclick=()=>showYear(year-1);
  $('year-next').onclick=()=>showYear(year+1);
  $('close-year').onclick=()=>dialog.close();
  return {begin,cancel,bindJump};
})();
