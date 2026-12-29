const test = require('node:test');
const assert = require('node:assert/strict');
const Night = require('../assets/night');
const Astronomy = require('../assets/vendor/astronomy.browser.min');

const site = {date:'2026-06-15', zone:'Asia/Seoul', lat:38.09, lng:127.07};
const sky = {alt:23, sun:-22, moonAlt:-10, gap:30, fraction:1};
const light = {penalty:0};
const score = (change={}, weather=null) => Night.grade({...sky, ...change},weather,light,10).score;

test('한국 밤은 자정에 다음 날짜로 넘어가며 기기 시간대와 무관하다', () => {
  const rows = Night.slots('2026-12-31',site.zone);
  assert.equal(rows.length,96);
  assert.equal(rows[48].ms,Date.parse('2026-12-31T15:00:00Z'));
  assert.equal(rows[48].date,'2027-01-01');
  assert.equal(rows[48].label,'다음 날 00:00');
  assert.equal(Night.shift('2028-02-28',1),'2028-02-29');
});

test('뉴욕 서머타임 전환일 23/25시간, 중복 시각 구분', () => {
  const spring = Night.slots('2026-03-07','America/New_York');
  assert.equal(spring.length,92);
  assert.ok(!spring.some(t=>t.clock==='02:00'));
  const fall = Night.slots('2026-10-31','America/New_York');
  assert.equal(fall.length,100);
  const one = fall.filter(t => t.clock==='01:30');
  assert.notEqual(one[0].label,one[1].label);
  assert.equal(one[1].ms-one[0].ms,3600000);
});

test('시차가 45분 단위인 장소도 현지 자정으로 표시', () => {
  assert.equal(Night.slots(site.date,'Asia/Kathmandu')[48].ms, Date.parse('2026-06-15T18:15Z'));
});

test('다음 날 구름을 UTC로 조회하고 자정 전후를 선형 보간', () => {
  const start = Date.parse('2026-06-14T15:00Z') / 1000;
  const hourly = {time:Array.from({length:48},(_,i)=>start+i*3600),
    cloud_cover:[...Array(24).fill(0),...Array(24).fill(100)]};
  const rows = Night.scan({...site,pack:{hourly}});
  assert.equal(rows[47].weather.total,75);
  assert.equal(rows[48].weather.total,100);
  assert.equal(rows[48].weather.high,null);
  assert.ok(rows[48].score < 50);
  assert.ok(Night.bestWindow(rows,true).end < 48);
});

test('누락된 예보 및 마지막 시각 이후는 맑음으로 대체하지 않는다', () => {
  const h = {time:[0,3600,7200],cloud_cover:[0,null,4]};
  assert.equal(Night.weatherAt(h,0).total,0);
  for (const t of [-1,900,3600,4500,7201]) assert.equal(Night.weatherAt(h,t*1000),null);
  assert.equal(Night.bestWindow([{score:80,ms:1,weather:null}],true),null);
});

test('태양 고도와 지평선 한계가 모든 점수보다 우선한다', () => {
  assert.equal(score({sun:12}),0);
  assert.equal(score({sun:-17.99}),0);
  assert.ok(score({sun:-18})>0);
  assert.equal(score({alt:9.99}),0);
  assert.equal(score({alt:-30}),0);
});

test('달과 코어의 구면 각거리, 밝기, 달이 진 뒤의 효과', () => {
  assert.ok(Math.abs(Night.separation(10,90,80,90)-70)<1e-8);
  assert.ok(Math.abs(Night.separation(0,1,0,359)-2)<1e-8);
  assert.ok(score({moonAlt:20,gap:5}) < score({moonAlt:20,gap:120}));
  assert.ok(score({moonAlt:35,fraction:1}) < score({moonAlt:35,fraction:0.2}));
  assert.equal(score({fraction:0}),score());
});

test('월상은 미 해군천문대의 2026년 6월 합삭·망 시각과 부합한다', () => {
  // https://aa.usno.navy.mil/calculated/moon/phases?year=2026 (UT)
  const phase = s => Astronomy.MoonPhase(new Date(s));
  assert.ok(Math.abs((phase('2026-06-15T02:54Z')+180)%360-180)<0.05);
  assert.ok(Math.abs(phase('2026-06-29T23:56Z')-180)<0.05);
});

test('분리된 후보를 잇지 않고 가장 높은 점수를 포함하는 구간을 선택', () => {
  const rows = [78,80,20,81,90,88,0].map((score,ms)=>({score,ms,weather:{}}));
  assert.deepEqual(Night.bestWindow(rows,true),{start:3,peak:4,end:5});
  rows[3].weather=null;
  assert.deepEqual(Night.bestWindow(rows,true),{start:4,peak:4,end:5});
  assert.equal(Night.bestWindow([{score:49,ms:1}]),null);
});

test('한국 여름의 남중 고도와 겨울 비관측기, 고위도 백야', () => {
  const rows = Night.scan(site);
  const high = rows.reduce((a,b) => a.alt>b.alt?a:b);
  assert.ok(Math.abs(high.alt-(90-38.09-29.0078))<0.15);
  assert.ok(Math.abs(high.az-180)<3);
  assert.ok(Night.bestWindow(rows));
  assert.equal(Night.bestWindow(Night.scan({...site,date:'2026-12-20'})),null);
  assert.equal(Night.bestWindow(Night.scan({...site,minAlt:25})),null);
  assert.ok(Night.scan({...site,lat:69.65,lng:18.95,zone:'Europe/Oslo'}).every(r=>r.sun>-18 && !r.score));
});

test('국내 도시 방향과 미지원 지역을 구분', () => {
  assert.ok(Night.cityLights(37.56,126.97)(0).penalty>40);
  assert.ok(Night.cityLights(35.18,129.08)(180).penalty>40);
  assert.equal(Night.cityLights(40.7,-74)(0).name,null);
});

test('달력과 지도 계산의 추천 시점 및 점수는 동일하다', () => {
  const full = Night.scan(site), quick = Night.scan({...site,quick:true});
  assert.deepEqual(quick.map(r=>r.score),full.map(r=>r.score));
  assert.deepEqual(Night.bestWindow(quick),Night.bestWindow(full));
});
