const test = require('node:test');
const assert = require('node:assert/strict');
const Night = require('../assets/night');
const Land = require('../assets/landscape');

const site = {lat:38.09,lng:127.07,zone:'Asia/Seoul',date:'2026-12-29'};
const hourly = (value,fog=null) => ({time:[0,3600],cloud_cover:[value,value],cloud_cover_2m:[fog,fog]});

test('연말 같은 좌표와 시각에 코어는 지평선 아래, 반중심은 동남동',()=>{
  const core=Night.scan(site);
  const winter=Night.scan({...site,winter:true});
  assert.ok(core.filter(r=>r.sun<=-18).every(r=>r.alt<0));
  assert.ok(winter[40].alt>65 && winter[40].az>100 && winter[40].az<110);
  assert.equal(Night.bestWindow(core),null);
  assert.ok(Night.bestWindow(winter));
  assert.ok(Night.summary({...site,winter:true}).score>=50);
});

test('기상청과 GFS를 같은 UTC 시각에 평균하고 안개는 별도로 보존',()=>{
  const f=Night.forecast({source:'GFS',hourly:hourly(15),kma:hourly(5,83)},900000);
  assert.deepEqual([f.local,f.global,f.total,f.fog,f.delta],[5,15,10,83,10]);
  const sky={alt:75,sun:-22,moonAlt:-2,gap:15,fraction:0};
  assert.ok(Night.grade(sky,f,{penalty:0},10).score<50);
});

test('예보 신뢰도는 운량 차이와 남은 시간으로 판정',()=>{
  const now=1234;
  const rating=(delta,h)=>Night.confidence({delta},now+h*3600000,now);
  assert.equal(rating(10,24),'높음');
  assert.equal(rating(10,25),'보통');
  assert.equal(rating(30,1),'낮음');
  assert.equal(rating(0,73),'낮음');
  assert.equal(rating(null,5),'단일 모델 · 비교 불가');
  assert.equal(Night.confidence(null,now,now),'미확인');
  assert.equal(rating(0,-1),'지난 시각');
});

test('모델 단절 시 남은 모델만 쓰고 자동 혼합값을 독립 모델로 세지 않음',()=>{
  const f=Night.forecast({source:'GFS',hourly:hourly(44),kma:hourly(null)},0);
  assert.equal(f.source,'GFS');
  assert.equal(f.delta,null);
  assert.equal(f.total,44);
  const one=Night.forecast({source:'자동',hourly:hourly(30),kma:hourly(20)},0);
  assert.equal(one.total,20);
  assert.equal(one.delta,null);
  assert.equal(Night.forecast({hourly:hourly(null),kma:hourly(null)},0),null);
});

test('Terrarium 표고 부호, 소수 및 투명 픽셀',()=>{
  assert.equal(Land.decode('dem',[128,10,128,255],0),10.5);
  assert.equal(Land.decode('dem',[127,255,0,255],0),-1);
  assert.equal(Land.decode('dem',[128,0,0,0],0),null);
  assert.equal(Land.decode('lamps',[0,0,0,255],0),0);
});

test('구면 전진과 메르카토르 픽셀 좌표',()=>{
  const [lat,lng]=Land.destination(0,179.99,90,5000);
  assert.ok(Math.abs(lat)<1e-8 && lng>180);
  assert.deepEqual(Land.pixel(0,0,8),[32768,32768]);
});

test('거리별 능선 고도각과 지구 곡률, 누락 표고 구분',()=>{
  const result=Land.ridge([[100,120],[200,210],[500,250]],100);
  assert.equal(result.distance,200);
  assert.ok(result.angle>28 && result.angle<29);
  assert.equal(Land.ridge([[20000,120]],100).angle,0);
  assert.equal(Land.ridge([[30,null]],100),null);
  assert.equal(Land.ridge([[30,0]],null),null);
});

test('북쪽 산과 동쪽 조명은 해당 방향에만 영향',()=>{
  const p=Land.profile(0,0,(lat)=>lat>0.001?100:0,()=>0,(_,lng)=>lng>0.001?0.8:0);
  assert.ok(p.ridges[0].angle>30);
  assert.equal(p.ridges[90].angle,0);
  assert.ok(p.lights[45]>p.lights[135]+0.4);
  const north=Night.lineOfSight(p,359.9,20,{penalty:0});
  assert.deepEqual(north.ridge,p.ridges[0]);
  assert.ok(Night.lineOfSight(p,90,10,{}).light.penalty>Night.lineOfSight(p,90,60,{}).light.penalty);
});

test('능선 차폐가 지도와 달력에 동일하게 적용됨',()=>{
  const options={...site,winter:true,profile:{ridges:Array(180).fill({angle:89,distance:100}),lights:Array(180).fill(null)}};
  const rows=Night.scan(options);
  assert.ok(rows[40].blocked);
  assert.equal(rows[40].score,0);
  assert.equal(Night.summary(options).score,0);
  assert.equal(Night.bestWindow(rows),null);
});

test('타일을 받지 못하면 지형은 미확인, 광해는 도시 추정치 사용',()=>{
  const empty=()=>null;
  const p=Land.profile(37,127,empty,empty,empty);
  const sight=Night.lineOfSight(p,180,20,{name:'서울',penalty:12});
  assert.equal(sight.ridge,null);
  assert.equal(sight.light.brightness,null);
  assert.equal(sight.light.penalty,12);
});
