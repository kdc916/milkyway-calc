// Shared by the map, the calendar, the national ranking and Node regression tests.
const Night = (function (A) {
  const STEP = 15 * 60000;
  const DAY = 86400000;
  const rad = Math.PI / 180;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const formatters = new Map();

  function local(ms, zone) {
    if (!formatters.has(zone)) {
      formatters.set(zone, new Intl.DateTimeFormat('sv-SE', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }));
    }
    const [date, clock] = formatters.get(zone).format(ms).split(' ');
    return {date, clock};
  }

  function shift(date, days) {
    return new Date(Date.parse(date + 'T00:00Z') + days * DAY).toISOString().slice(0, 10);
  }

  // Anchor at local noon, away from typical daylight-saving transitions.
  // Advance in elapsed time so a skipped or repeated hour keeps its real forecast.
  function noon(date, zone) {
    const target = Date.parse(date + 'T12:00Z');
    let ms = target;
    for (let i = 0; i < 3; i++) {
      const p = local(ms, zone);
      const delta = target - Date.parse(p.date + 'T' + p.clock + 'Z');
      if (!delta) return ms;
      ms += delta;
    }
    throw new RangeError('현지 달력에 없는 날짜입니다.');
  }

  function slots(date, zone) {
    const end = noon(shift(date, 1), zone);
    const times = [];
    for (let ms = noon(date, zone); ms < end; ms += STEP) {
      const p = local(ms, zone);
      times.push({ms, ...p, label: (p.date === date ? '' : '다음 날 ') + p.clock});
    }
    const counts = new Map();
    for (const t of times) counts.set(t.label, (counts.get(t.label) || 0) + 1);
    const seen = new Set();
    for (const t of times) {
      if (counts.get(t.label) > 1) {
        const key = t.label;
        t.label += seen.has(key) ? ' ②' : ' ①';
        seen.add(key);
      }
    }
    return times;
  }

  function weatherAt(hourly, ms) {
    const times = hourly?.time;
    if (!times?.length) return null;
    const seconds = ms / 1000;
    const i = Math.floor((seconds - times[0]) / 3600);
    if (!Number.isFinite(times[i])) return null;
    const f = (seconds - times[i]) / 3600;
    if (f < 0 || f >= 1 || (f && times[i+1] - times[i] !== 3600)) return null;
    function sample(key) {
      const a = hourly[key]?.[i], b = hourly[key]?.[i+1];
      if (!Number.isFinite(a) || (f && !Number.isFinite(b))) return null;
      return f ? a + (b - a) * f : a;
    }
    function cloud(key) {
      const v = sample('cloud_cover' + key);
      return v !== null && v >= 0 && v <= 100 ? v : null;
    }
    const total = cloud('');
    if (total === null) return null;
    return {total, fog:cloud('_2m'), low:cloud('_low'), mid:cloud('_mid'), high:cloud('_high'),
      temp:sample('temperature_2m'), dew:sample('dew_point_2m'), wind:sample('wind_speed_10m')};
  }

  function forecast(pack, ms) {
    const global = weatherAt(pack?.hourly,ms);
    const local = weatherAt(pack?.kma,ms);
    if (!global && !local) return null;
    const pair = local && global && pack.source === 'GFS';
    const w = {...(local || global)};
    if (pair) {
      for (const key of ['total','low','mid','high']) {
        const a = local[key], b = global[key];
        w[key] = a === null || b === null ? a ?? b : (a+b)/2;
      }
    }
    for (const key of ['dew','temp','wind']) w[key] ??= global?.[key] ?? null;
    w.local = local?.total ?? null;
    w.global = global?.total ?? null;
    w.delta = pair ? Math.abs(local.total-global.total) : null;
    w.source = pair ? 'LDPS + GFS' : local ? 'LDPS' : pack.source || '자동';
    return w;
  }

  function confidence(w,ms,now) {
    if (!w) return '미확인';
    const hours = (ms-now)/3600000;
    if (hours < 0) return '지난 시각';
    if (hours > 72 || w.delta >= 30) return '낮음';
    if (w.delta == null) return '단일 모델 · 비교 불가';
    return hours <= 24 && w.delta <= 10 ? '높음' : '보통';
  }

  function separation(alt1, az1, alt2, az2) {
    const a = alt1*rad, b = alt2*rad;
    return Math.acos(clamp(Math.sin(a)*Math.sin(b) +
      Math.cos(a)*Math.cos(b)*Math.cos((az1-az2)*rad), -1, 1)) / rad;
  }

  // Approximate city centres and influence radii (km), not measured sky brightness.
  const cities = [
    ['서울',37.57,126.98,100], ['인천',37.46,126.71,52], ['수원',37.26,127.03,50],
    ['춘천',37.88,127.73,25], ['강릉',37.75,128.88,25], ['원주',37.34,127.92,30],
    ['천안',36.82,127.15,35], ['청주',36.64,127.49,40], ['대전',36.35,127.38,50],
    ['전주',35.82,127.15,35], ['광주',35.16,126.85,50], ['대구',35.87,128.60,58],
    ['부산',35.18,129.08,65], ['울산',35.54,129.31,45], ['창원',35.23,128.68,38],
    ['포항',36.02,129.34,35], ['제주',33.50,126.53,30]
  ];
  function cityLights(lat, lng) {
    const nearby = [];
    for (const [name, y, x, radius] of cities) {
      const dist = separation(lat, lng, y, x) * 111.195;
      if (dist >= radius) continue;
      const d = (x-lng)*rad;
      const bearing = Math.atan2(Math.sin(d)*Math.cos(y*rad),
        Math.cos(lat*rad)*Math.sin(y*rad)-Math.sin(lat*rad)*Math.cos(y*rad)*Math.cos(d))/rad;
      nearby.push({name, bearing, ratio:dist/radius});
    }
    return az => {
      let strongest = {name:null, penalty:0};
      for (const {name, bearing, ratio} of nearby) {
        const alignment = Math.max(0, Math.cos((az-bearing)*rad)) ** 6;
        const penalty = 55 * Math.max(1-ratio*3, (1-ratio)*alignment);
        if (penalty > strongest.penalty) strongest = {name, penalty};
      }
      return strongest;
    };
  }

  function sky(ms, observer, minAlt, quick, winter) {
    const t = A.MakeTime(new Date(ms));
    // Sgr A* in J2000, rotated to the observer's horizon of date.
    // For the winter band, use Galactic longitude 180°, latitude 0°.
    const v = winter
      ? A.RotateVector(A.Rotation_GAL_EQJ(), A.VectorFromSphere(new A.Spherical(0,180,1),t))
      : A.VectorFromSphere(new A.Spherical(-29.0078,266.4168,1),t);
    const core = A.HorizonFromVector(A.RotateVector(A.Rotation_EQJ_HOR(t, observer), v), 'normal');
    if (quick && core.lat < minAlt) return null;
    function position(body, refraction) {
      const eq = A.Equator(body, t, observer, true, true);
      return A.Horizon(t, observer, eq.ra, eq.dec, refraction);
    }
    const sun = position('Sun', undefined).altitude;
    if (quick && sun > -18) return null;
    const moon = position('Moon', 'normal');
    const fraction = A.Illumination('Moon', t).phase_fraction;
    const gap = separation(core.lat, core.lon, moon.altitude, moon.azimuth);
    return {alt:core.lat, az:core.lon, sun, moonAlt:moon.altitude, gap, fraction};
  }

  // Suitability heuristic. All views use the same eligibility and deductions.
  function grade(sky, weather, light, minAlt) {
    const {alt, sun, moonAlt, gap, fraction} = sky;
    const moonLoss = moonAlt <= 0 ? 0 : fraction ** 1.5 *
      (24 + 40 * Math.sin(moonAlt*rad) + 38 * Math.exp(-gap/32)) * Math.min(1, moonAlt/5);
    const cloudLoss = weather ? Math.max(weather.total * 0.8,
      (weather.fog ?? 0), (weather.low ?? 0)*0.85, (weather.mid ?? 0)*0.8, (weather.high ?? 0)*0.9) : 0;
    const height = 100 * (1 - Math.exp(-Math.max(0, alt)/12));
    const target = sky.winter ? '반중심' : '코어';
    const blocked = sky.ridge != null && alt <= sky.ridge.angle;
    const score = sun > -18 || alt < minAlt || blocked ? 0 :
      Math.round(clamp(height - moonLoss - cloudLoss - light.penalty, 0, 100));
    let reason;
    if (sun > -18) reason = sun >= 0 ? '낮 · 태양이 떠 있습니다' : '박명 · 하늘이 아직 밝습니다';
    else if (alt < 0) reason = target + ' 지평선 아래';
    else if (blocked) reason = '산 능선에 가려지는 방향입니다';
    else if (alt < minAlt) reason = '설정한 최소 고도 미만입니다';
    else if (score >= 50) reason = !weather ? '예보 미확인 · 천문 조건 양호' :
      score >= 75 ? '관측 추천' : '관측 가능 · 현장 확인';
    else if (cloudLoss >= Math.max(10, moonLoss, light.penalty)) reason = '구름 간섭이 큽니다';
    else if (moonLoss >= Math.max(10, light.penalty)) reason = '달빛 간섭이 큽니다';
    else reason = light.penalty >= 10 ? '야간 광원 주의' : target + ' 고도가 낮습니다';
    return {score, reason, moonLoss, cloudLoss, blocked};
  }

  function lineOfSight(profile, az, alt, fallback) {
    const index = Math.round(az/2)%180;
    const ridge = profile?.ridges[index] ?? null;
    const brightness = profile?.lights[index] ?? null;
    // Relative brightness only. Prefer local image sampling over city radii.
    const light = brightness === null ? {...fallback,brightness:null} :
      {name:'VIIRS', brightness, penalty:Math.min(60,brightness*105) *
        (1-0.45*Math.sin(Math.max(0,alt)*rad))};
    return {ridge,light};
  }

  function scan({date, zone, lat, lng, minAlt=10, pack=null, quick=false, winter=false, profile=null}) {
    const observer = new A.Observer(lat, lng, profile?.ground ?? pack?.elevation ?? 0);
    const lights = cityLights(lat, lng);
    return slots(date, zone).map(t => {
      const coords = sky(t.ms, observer, minAlt, quick, winter);
      if (!coords) return {...t, score:0};
      const weather = forecast(pack,t.ms);
      const {ridge,light} = lineOfSight(profile,coords.az,coords.alt,lights(coords.az));
      coords.ridge = ridge;
      coords.winter = winter;
      return {...t, ...coords, weather, light, ...grade(coords, weather, light, minAlt)};
    });
  }

  function bestWindow(rows, requireWeather=false, from=-Infinity) {
    let best = null;
    const eligible = r => r && r.ms >= from && r.score >= 50 && (!requireWeather || r.weather);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (eligible(r) && (!best || r.score > rows[best.peak].score ||
          (r.score === rows[best.peak].score && r.alt > rows[best.peak].alt))) {
        best = {peak:i, start:i, end:i};
      }
    }
    if (!best) return null;
    const threshold = rows[best.peak].score * 0.85;
    const near = r => eligible(r) && r.score >= threshold;
    while (near(rows[best.start-1])) best.start--;
    while (near(rows[best.end+1])) best.end++;
    return best;
  }

  function summary(options) {
    const rows = scan({...options,quick:true,pack:null});
    const best = bestWindow(rows);
    if (!best) return {day:options.date,score:0};
    const {clock,label,ms,score} = rows[best.peak];
    return {day:options.date,score,clock,label,ms,length:best.end-best.start};
  }

  return {local, shift, slots, weatherAt, forecast, confidence, separation, cityLights,
    grade, scan, bestWindow, lineOfSight, summary};
})(typeof module === 'object' ? require('./vendor/astronomy.browser.min.js') : Astronomy);

if (typeof module === 'object') module.exports = Night;
