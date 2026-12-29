// =========================
// Custom Modal System (replaces alert, confirm, prompt)
// =========================
const $ = (id) => document.getElementById(id);
const setVisible = (el, visible, display = 'block') => {
  el.style.display = visible ? display : 'none';
};

function showCustomModal(type, msg, defaultText = '') {
  return new Promise(resolve => {
    const overlay = $('custom-modal-overlay');
    const msgEl = $('custom-modal-msg');
    const inputEl = $('custom-modal-input');
    const btnOk = $('custom-modal-ok');
    const btnCancel = $('custom-modal-cancel');

    msgEl.textContent = msg;
    setVisible(overlay, true, 'flex');

    if (type === 'prompt') {
      setVisible(inputEl, true);
      inputEl.value = defaultText;
      setVisible(btnCancel, true);
      inputEl.focus();
    } else if (type === 'confirm') {
      setVisible(inputEl, false);
      setVisible(btnCancel, true);
    } else {
      setVisible(inputEl, false);
      setVisible(btnCancel, false);
    }

    const cleanup = () => {
      setVisible(overlay, false);
      btnOk.onclick = null;
      btnCancel.onclick = null;
    };

    btnOk.onclick = () => {
      cleanup();
      if (type === 'prompt') resolve(inputEl.value);
      else resolve(true);
    };

    btnCancel.onclick = () => {
      cleanup();
      if (type === 'prompt') resolve(null);
      else resolve(false);
    };
  });
}

window.showCustomAlert = (msg) => showCustomModal('alert', msg);
window.showCustomConfirm = (msg) => showCustomModal('confirm', msg);
window.showCustomPrompt = (msg, def) => showCustomModal('prompt', msg, def);


// =========================
// Utilities
// =========================
function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function norm360(d){ d = d % 360; if(d < 0) d += 360; return d; }
function signedDeltaDeg(targetDeg, currentDeg){
  let d = norm360(targetDeg) - norm360(currentDeg);
  if(d > 180) d -= 360;
  if(d < -180) d += 360;
  return d;
}
function azToCompassKR(az){
  const dirs = ["북","북북동","북동","동북동","동","동남동","남동","남남동","남","남남서","남서","서남서","서","서북서","북서","북북서"];
  const idx = Math.round((norm360(az) / 22.5)) % 16;
  return dirs[idx];
}
function escapeHtml(str){
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function haversineKm(lat1, lon1, lat2, lon2){
  const R = 6371;
  const rad = Math.PI/180;
  const dLat = (lat2-lat1)*rad;
  const dLon = (lon2-lon1)*rad;
  const a = Math.sin(dLat/2)**2 +
    Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin(dLon/2)**2;
  return 2*R*Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// =========================
// Help toggle (persist)
// =========================
(function initHelpToggle(){
  const btn = document.getElementById('btn-help-toggle');
  const body = document.getElementById('help-body');
  const badge = document.getElementById('help-badge');
  const KEY = "mw_help_open";
  const saved = localStorage.getItem(KEY);
  let open = (saved === null) ? false : (saved === "1");
  function apply(){
    body.style.display = open ? "block" : "none";
    badge.textContent = open ? "OPEN" : "CLOSED";
    badge.style.color = open ? "#0df" : "#aaa";
    badge.style.background = open ? "rgba(0,221,255,0.10)" : "rgba(255,255,255,0.06)";
  }
  apply();
  btn.addEventListener('click', () => {
    open = !open;
    localStorage.setItem(KEY, open ? "1" : "0");
    apply();
  });
})();

// =========================
// Map init
// =========================
const map = L.map('map', { zoomControl: false }).setView([38.09, 127.07], 10);
L.control.zoom({ position: 'topleft' }).addTo(map);

let myLocation = null;
const KEY_MYLOC = "mw_my_location";

(function loadMyLoc(){
  try{
    const v = JSON.parse(localStorage.getItem(KEY_MYLOC) || "null");
    if(v && typeof v.lat==="number" && typeof v.lng==="number") myLocation = v;
  }catch(e){}
})();

function saveMyLoc(lat,lng){
  myLocation = {lat,lng};
  localStorage.setItem(KEY_MYLOC, JSON.stringify(myLocation));
}

const LocateControl = L.Control.extend({
  options: { position: 'topleft' },
  onAdd: function(map) {
    const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control leaflet-control-locate');
    container.innerHTML = '📍';
    container.title = '내 위치로 이동 (거리 페널티 기준점도 저장)';

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.on(container, 'click', (e) => {
      L.DomEvent.stop(e);
      if (navigator.geolocation) {
        container.innerHTML = '⌛';
        navigator.geolocation.getCurrentPosition(
          pos => {
            container.innerHTML = '📍';
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            saveMyLoc(lat, lng);
            map.setView([lat, lng], 11);
            analyzeData(lat, lng, "내 위치 (현위치)");
            if(window.innerWidth <= 768) {
              document.getElementById('ui-panel').classList.add('collapsed');
            }
          },
          err => {
            container.innerHTML = '📍';
            showCustomAlert('위치 정보를 가져올 수 없습니다. 브라우저의 위치 권한을 확인해주세요.');
          }
        );
      } else {
        showCustomAlert('이 브라우저에서는 위치 정보가 지원되지 않습니다.');
      }
    });
    return container;
  }
});
map.addControl(new LocateControl());

const standardLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' });
const darkLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19, attribution: '&copy; CARTO' });
const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: '&copy; Esri' });
let currentBaseLayer = darkLayer;
currentBaseLayer.addTo(map);

const lightPollutionLayer = L.tileLayer(
  'https://tiles.arcgis.com/tiles/b3fMqPOmotX6SV4k/arcgis/rest/services/ArtificialSkyBrightness/MapServer/tile/{z}/{y}/{x}',
  { opacity: 0.6, maxNativeZoom: 6, maxZoom: 19, zIndex: 10 }
).addTo(map);

// =========================
// Mobile bottom sheet swipe
// =========================
(function initMobilePanelDrag(){
  const panel  = document.getElementById('ui-panel');
  const handle = document.getElementById('mobile-toggle');

  const PEEK = 54;
  const OPEN_THRESHOLD_RATIO = 0.75;
  const CLOSE_THRESHOLD_RATIO = 0.18;
  const TOP_DRAG_ZONE = 54;
  const TAP_MOVE_PX = 10;

  let startY = 0;
  let startX = 0;
  let startTranslate = 0;
  let currentTranslate = 0;
  let dragging = false;

  let tapStartX = 0, tapStartY = 0, tapActive = false;

  const isMobile = () => window.innerWidth <= 768;

  function getMaxTranslate(){
    const h = panel.getBoundingClientRect().height;
    return Math.max(0, h - PEEK);
  }
  function setTranslate(y){ panel.style.transform = `translateY(${y}px)`; }
  function clearTranslate(){ panel.style.transform = ''; }

  function expand(){
    panel.classList.remove('collapsed');
    handle.setAttribute('aria-expanded','true');
    panel.style.transition = '';
    panel.style.overflowY = 'auto';
    panel.style.webkitOverflowScrolling = 'touch';
    panel.style.touchAction = 'pan-y';
    clearTranslate();
  }
  function collapse(){
    panel.classList.add('collapsed');
    handle.setAttribute('aria-expanded','false');
    panel.style.transition = '';
    panel.style.overflowY = 'hidden';
    panel.style.webkitOverflowScrolling = 'auto';
    panel.style.touchAction = 'none';
    clearTranslate();
    panel.scrollTop = 0;
  }
  function isCollapsed(){ return panel.classList.contains('collapsed'); }

  function withinTopZone(clientY){
    const rect = panel.getBoundingClientRect();
    return clientY <= (rect.top + TOP_DRAG_ZONE);
  }
  function canStartDrag(target, clientY){
    if(!isMobile()) return false;
    if(isCollapsed()) return true;
    const isHandle = handle && (target === handle || handle.contains(target));
    const atTop = panel.scrollTop <= 0;
    return isHandle || (withinTopZone(clientY) && atTop);
  }

  function onTouchStart(e){
    if(!isMobile()) return;
    const t = e.touches[0];
    startY = t.clientY;
    startX = t.clientX;

    if(isCollapsed()){
      tapActive = true;
      tapStartX = startX;
      tapStartY = startY;
    } else {
      tapActive = false;
    }

    if(!canStartDrag(e.target, t.clientY)) return;

    dragging = true;
    panel.style.transition = 'none';

    const maxT = getMaxTranslate();
    startTranslate = isCollapsed() ? maxT : 0;
    currentTranslate = startTranslate;

    setTranslate(currentTranslate);
    if(e.cancelable) e.preventDefault();
  }

  function onTouchMove(e){
    if(!isMobile()) return;
    const t = e.touches[0];
    const dy = t.clientY - startY;
    const dx = t.clientX - startX;

    if(tapActive && (Math.abs(dx) > TAP_MOVE_PX || Math.abs(dy) > TAP_MOVE_PX)){
      tapActive = false;
    }
    if(!dragging) return;

    const maxT = getMaxTranslate();
    if(!isCollapsed() && dy < 0){
      dragging = false;
      panel.style.transition = '';
      clearTranslate();
      return;
    }

    let next = startTranslate + dy;
    next = clamp(next, 0, maxT);

    currentTranslate = next;
    setTranslate(currentTranslate);

    if(e.cancelable) e.preventDefault();
  }

  function onTouchEnd(){
    if(!isMobile()) return;

    if(dragging && (tapActive || Math.abs(currentTranslate - startTranslate) < TAP_MOVE_PX)){
      dragging = false;
      if (!isCollapsed()) { collapse(); return; }
      expand();
      tapActive = false;
      return;
    }

    if(!dragging) return;

    dragging = false;
    panel.style.transition = '';

    const maxT = getMaxTranslate();
    if(isCollapsed()){
      const openThreshold = maxT * OPEN_THRESHOLD_RATIO;
      if(currentTranslate < openThreshold) expand();
      else collapse();
    } else {
      const closeThreshold = maxT * CLOSE_THRESHOLD_RATIO;
      if(currentTranslate > closeThreshold) collapse();
      else expand();
    }
    tapActive = false;
  }

  panel.addEventListener('touchstart', onTouchStart, { passive:false });
  panel.addEventListener('touchmove',  onTouchMove,  { passive:false });
  panel.addEventListener('touchend',   onTouchEnd,   { passive:true  });
  panel.addEventListener('touchcancel',onTouchEnd,   { passive:true  });

  handle.addEventListener('click', () => { if(!isMobile()) return; isCollapsed() ? expand() : collapse(); });

  window.addEventListener('resize', () => {
    panel.style.transition = '';
    clearTranslate();
    if(isMobile()){
      if(isCollapsed()) { panel.style.overflowY='hidden'; panel.style.touchAction='none'; }
      else { panel.style.overflowY='auto'; panel.style.touchAction='pan-y'; panel.style.webkitOverflowScrolling='touch'; }
    } else {
      panel.style.overflowY = 'auto';
      panel.style.touchAction = 'auto';
    }
  });
})();

// =========================
// Favorites
// =========================
function loadFavorites() {
  const sel = document.getElementById('favorite-spots');
  sel.innerHTML = '<option value="">저장된 장소 선택...</option>';
  let favs = JSON.parse(localStorage.getItem('mw_fav_spots') || '[]');
  favs.forEach((f, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = f.name;
    sel.appendChild(opt);
  });
}
window.saveFavorite = async function(ev, lat, lng, defaultName) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  let favs = JSON.parse(localStorage.getItem('mw_fav_spots') || '[]');
  let name = await showCustomPrompt("저장할 장소 이름을 입력하세요:", defaultName || '새로운 관측지');
  if (!name) return;
  favs.push({ name: name, lat: lat, lng: lng });
  localStorage.setItem('mw_fav_spots', JSON.stringify(favs));
  loadFavorites();
  showCustomAlert(`'${name}'이(가) 즐겨찾기에 저장되었습니다.`);
};
document.getElementById('favorite-spots').addEventListener('change', function(e) {
  const val = e.target.value;
  if (val === "") return;
  let favs = JSON.parse(localStorage.getItem('mw_fav_spots') || '[]');
  const spot = favs[val];
  if (spot) {
    map.setView([spot.lat, spot.lng], 11);
    analyzeData(spot.lat, spot.lng, spot.name);
    if(window.innerWidth <= 768) document.getElementById('ui-panel').classList.add('collapsed');
  }
});
document.getElementById('btn-del-fav').addEventListener('click', async function() {
  const sel = document.getElementById('favorite-spots');
  const val = sel.value;
  if (val === "") { showCustomAlert("삭제할 장소를 먼저 선택하세요."); return; }
  let favs = JSON.parse(localStorage.getItem('mw_fav_spots') || '[]');
  const name = favs[val].name;
  if(await showCustomConfirm(`'${name}'을(를) 삭제하시겠습니까?`)) {
    favs.splice(val, 1);
    localStorage.setItem('mw_fav_spots', JSON.stringify(favs));
    loadFavorites();
    map.closePopup();
  }
});
loadFavorites();

// =========================
// Search (Nominatim) - 안정화 패치
// =========================
const elSearchStatus  = document.getElementById('search-status');
const elSearchResults = document.getElementById('search-results');
const btnClearResults = document.getElementById('btn-clear-results');
let searchAbort = null;

// ✅ 디바운스/캐시
const SEARCH_MIN_INTERVAL_MS = 1200;
let lastSearchTs = 0;

const SEARCH_CACHE_TTL = 30 * 1000; // 30초
const searchCache = new Map(); // key -> {ts, data}

function setSearchStatus(text, color="#0df", show=true){
  elSearchStatus.style.display = show ? 'block' : 'none';
  elSearchStatus.style.color = color;
  elSearchStatus.textContent = text || "";
}
function clearSearchUI(){
  elSearchResults.innerHTML = "";
  elSearchResults.style.display = "none";
  btnClearResults.style.display = "none";
  setSearchStatus("", "#0df", false);
}
btnClearResults.addEventListener('click', clearSearchUI);

function renderSearchResults(items){
  if(!items || items.length === 0){
    clearSearchUI();
    return;
  }
  elSearchResults.innerHTML = items.map((it, idx) => {
    const main = (it.display_name || "").split(",")[0] || "결과";
    const sub = (it.display_name || "").replace(main + ",", "").trim();
    const lat = parseFloat(it.lat).toFixed(4);
    const lng = parseFloat(it.lon).toFixed(4);
    return `
      <div class="search-item" data-idx="${idx}">
        <div class="search-main">📍 ${escapeHtml(main)}</div>
        <div class="search-sub">${escapeHtml(sub || it.display_name || "")}</div>
        <div class="search-meta">
          <span>${escapeHtml(it.type || it.class || "location")}</span>
          <span>${lat}, ${lng}</span>
        </div>
      </div>
    `;
  }).join("");

  elSearchResults.style.display = "block";
  btnClearResults.style.display = "block";

  elSearchResults.onclick = (e) => {
    const item = e.target.closest('.search-item');
    if(!item) return;
    const idx = parseInt(item.dataset.idx, 10);
    const it = items[idx];
    if(!it) return;
    const lat = parseFloat(it.lat);
    const lng = parseFloat(it.lon);
    const displayName = (it.display_name || "").split(',')[0] || "선택한 위치";

    map.setView([lat, lng], 11);
    analyzeData(lat, lng, displayName);

    clearSearchUI();
    if(window.innerWidth <= 768) document.getElementById('ui-panel').classList.add('collapsed');
  };
}

async function performSearchNow() {
  const query = document.getElementById('search-input').value.trim();
  if (!query) return;
  const coords = query.match(/^([+-]?[0-9]+(?:[.][0-9]+)?)\s*,\s*([+-]?[0-9]+(?:[.][0-9]+)?)$/);
  if (coords) {
    const lat = Number(coords[1]), lng = Number(coords[2]);
    if (Math.abs(lat)>85 || Math.abs(lng)>180) {
      setSearchStatus('지도 범위는 위도 ±85°, 경도 ±180°입니다.', '#fd0');
      return;
    }
    searchAbort?.abort();
    clearSearchUI();
    map.setView([lat,lng],11);
    analyzeData(lat,lng);
    return;
  }

  const now = Date.now();
  if (now - lastSearchTs < SEARCH_MIN_INTERVAL_MS) {
    setSearchStatus("검색이 너무 빠릅니다. 잠시만 기다려주세요.", "#fd0", true);
    return;
  }
  lastSearchTs = now;

  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && (now - cached.ts) < SEARCH_CACHE_TTL) {
    setSearchStatus(`캐시 결과 ${cached.data.length}개 (클릭하여 이동)`, "#0df", true);
    renderSearchResults(cached.data);
    return;
  }

  const btn = document.getElementById('btn-search');
  const originalText = btn.innerText;
  btn.innerText = "⏳...";
  btn.disabled = true;
  setSearchStatus("검색 중...", "#0df", true);

  if (searchAbort) searchAbort.abort();
  searchAbort = new AbortController();

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=ko&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      signal: searchAbort.signal,
      headers: { "Accept": "application/json" }
    });
    if (!response.ok) {
      if (response.status === 429) setSearchStatus("요청이 너무 많아요(429). 10~30초 후 다시 검색해주세요.", "#fd0", true);
      else setSearchStatus(`검색 실패(${response.status}). 네트워크/정책 이슈일 수 있어요.`, "#f55", true);
      renderSearchResults([]);
      return;
    }
    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) {
      searchCache.set(cacheKey, { ts: now, data });
      setSearchStatus(`검색 결과 ${data.length}개 (클릭하여 이동)`, "#0df", true);
      renderSearchResults(data);
    } else {
      setSearchStatus("검색 결과가 없습니다. 다른 키워드를 써보세요.", "#fd0", true);
      renderSearchResults([]);
    }
  } catch (error) {
    if (error && error.name === "AbortError") return;
    console.error("Geocoding error:", error);
    setSearchStatus("검색 중 오류가 발생했습니다. (네트워크/정책 이슈 가능)", "#f55", true);
    renderSearchResults([]);
  } finally {
    btn.innerText = originalText;
    btn.disabled = false;
  }
}

document.getElementById('btn-search').addEventListener('click', performSearchNow);
document.getElementById('search-input').addEventListener('keypress', (e) => { if (e.key === 'Enter') performSearchNow(); });
// =========================
// Compass sensor (real-time heading)
// =========================
const switchCompass = document.getElementById('switch-compass');
const headingText = document.getElementById('heading-text');
const turnText = document.getElementById('turn-text');
const compassStatus = document.getElementById('compass-status');

let compassEnabled = false;
let lastHeadingDeg = null;
let lastMWAzDeg = null;
let orientationHandler = null;

function updateCompassPanelUI(){
  switchCompass.classList.toggle('on', compassEnabled);
  switchCompass.setAttribute('aria-checked', compassEnabled ? 'true' : 'false');

  headingText.textContent = (lastHeadingDeg == null) ? "--°" : `${Math.round(lastHeadingDeg)}°`;
  if(lastHeadingDeg == null || lastMWAzDeg == null){
    turnText.textContent = "--";
  } else {
    const d = signedDeltaDeg(lastMWAzDeg, lastHeadingDeg);
    const abs = Math.round(Math.abs(d));
    if(abs < 5) turnText.textContent = "정면 ✅";
    else turnText.textContent = (d > 0) ? `오른쪽 ${abs}°` : `왼쪽 ${abs}°`;
  }

  if(!compassEnabled) {
    compassStatus.textContent = "OFF";
    compassStatus.style.color = "#aaa";
  } else {
    compassStatus.textContent = (lastHeadingDeg == null)
      ? "북쪽 기준 센서 대기 중 · 기기를 수평으로 놓으세요"
      : "ON (내비게이션처럼 안내 중)";
    compassStatus.style.color = "#0df";
  }
}

function getScreenOrientationAngle(){
  const so = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : null;
  if(so != null) return so;
  const w = window.orientation;
  if(typeof w === 'number') return w;
  return 0;
}

function headingFromDeviceOrientationEvent(e){
  if(typeof e.webkitCompassHeading === 'number') {
    return norm360(e.webkitCompassHeading);
  }
  // Relative orientation has no north reference.
  if (!e.absolute || !Number.isFinite(e.alpha)) return null;
  const alpha = e.alpha;
  let heading = 360 - alpha;
  const screenAngle = getScreenOrientationAngle();
  heading = heading + screenAngle;
  return norm360(heading);
}

async function enableCompass(){
  compassEnabled = true;
  lastHeadingDeg = null;
  try{
    if(typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function'){
      const res = await DeviceOrientationEvent.requestPermission();
      if(res !== 'granted'){
        compassEnabled = false;
        updateCompassPanelUI();
        compassStatus.textContent = "권한 거부됨 (iOS 설정/권한 확인)";
        compassStatus.style.color = "#f55";
        return;
      }
    }
  }catch(err){
    compassEnabled = false;
    updateCompassPanelUI();
    compassStatus.textContent = "센서 권한 요청 실패";
    compassStatus.style.color = "#f55";
    return;
  }

  orientationHandler = (e) => {
    const h = headingFromDeviceOrientationEvent(e);
    if(h == null) return;
    if(lastHeadingDeg == null){
      lastHeadingDeg = h;
    } else {
      const d = signedDeltaDeg(h, lastHeadingDeg);
      lastHeadingDeg = norm360(lastHeadingDeg + d * 0.25);
    }
    updateCompassPanelUI();
    updatePopupNavIfAny();
  };
  if (!compassEnabled) { orientationHandler = null; return; }
  window.addEventListener('deviceorientationabsolute', orientationHandler, true);
  window.addEventListener('deviceorientation', orientationHandler, true);
  updateCompassPanelUI();
}

function disableCompass(){
  compassEnabled = false;
  if(orientationHandler){
    window.removeEventListener('deviceorientationabsolute', orientationHandler, true);
    window.removeEventListener('deviceorientation', orientationHandler, true);
    orientationHandler = null;
  }
  lastHeadingDeg = null;
  updateCompassPanelUI();
  updatePopupNavIfAny();
}

async function toggleCompass(){
  if(compassEnabled) disableCompass();
  else await enableCompass();
}

switchCompass.addEventListener('click', toggleCompass);
switchCompass.addEventListener('keydown', (e) => {
  if(e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleCompass(); }
});
updateCompassPanelUI();
// =========================
// Elevation + Wind + Distance
// =========================
function elevationBonus(elevM){
  if(elevM == null || !isFinite(elevM)) return 0;
  if(elevM < 50) return -4;
  if(elevM < 300) return (elevM - 50) / 250 * 4;
  if(elevM < 900) return 4 + (elevM - 300) / 600 * 7;
  if(elevM < 1400) return 11 + (elevM - 900) / 500 * 3;
  return 14;
}

function elevationPenaltyForAccess(elevM, isGrid){
  if(!isGrid) return 0;
  if(elevM == null || !isFinite(elevM)) return 0;
  if(elevM <= 1000) return 0;
  if(elevM <= 1500) return (elevM - 1000) / 500 * 3;
  return 3.5;
}

function windPenalty(windMs, elevM){
  if(windMs == null || !isFinite(windMs)) return 0;
  const e = (elevM == null || !isFinite(elevM)) ? 0 : elevM;
  const elevFactor = clamp(1.0 + (e / 2000) * 0.5, 1.0, 1.5);
  const eff = windMs * elevFactor;

  if(eff < 3.5) return 0;
  if(eff < 5.0) return (eff - 3.5) * 2.5;
  if(eff < 7.0) return 4 + (eff - 5.0) * 4.5;
  if(eff < 9.0) return 13 + (eff - 7.0) * 6.0;
  return 25 + (eff - 9.0) * 8.0;
}

function distancePenaltyKm(distKm){
  if(distKm == null || !isFinite(distKm)) return 0;
  if(distKm <= 30) return 0;
  if(distKm <= 120) return (distKm - 30) / 90 * 10;
  if(distKm <= 250) return 10 + (distKm - 120) / 130 * 18;
  return 28 + clamp((distKm - 250) / 250 * 10, 0, 10);
}

// ✅ 육지 억제 강화(낮은 해발 소프트 페널티)
function lowElevationSeaLikePenalty(elevM, isGrid){
  if(elevM == null || !isFinite(elevM)) return 0;
  if(elevM < 2) return isGrid ? 18 : 10;
  if(elevM < 8) return isGrid ? 12 : 6;
  if(elevM < 20) return isGrid ? 6 : 3;
  return 0;
}

// =========================
// Compass popup UI helpers
// =========================
function buildCompassSvgHtml(idPrefix, mwAzDeg){
  const mwArrowId = `${idPrefix}-mwArrow`;
  const navArrowId = `${idPrefix}-navArrow`;
  const navTextId = `${idPrefix}-navText`;

  return `
    <div class="card" style="margin-top:0;">
      <div class="row" style="align-items:flex-start;">
        <div style="flex:0 0 76px;">
          <svg width="76" height="76" viewBox="0 0 64 64" aria-label="나침반" style="display:block;">
            <defs>
              <filter id="${idPrefix}-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="2.2" result="blur"/>
                <feMerge>
                  <feMergeNode in="blur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
            </defs>
            <circle cx="32" cy="32" r="30" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
            <text x="32" y="12" text-anchor="middle" font-size="9" fill="#bbb" font-weight="800">N</text>
            <text x="54" y="35" text-anchor="middle" font-size="9" fill="#bbb" font-weight="800">E</text>
            <text x="32" y="58" text-anchor="middle" font-size="9" fill="#bbb" font-weight="800">S</text>
            <text x="10" y="35" text-anchor="middle" font-size="9" fill="#bbb" font-weight="800">W</text>
            <g id="${mwArrowId}" transform="rotate(${mwAzDeg} 32 32)" filter="url(#${idPrefix}-glow)">
              <path d="M32 10 L38 30 L32 26 L26 30 Z" fill="#ff00ff"/>
              <circle cx="32" cy="32" r="2.4" fill="#ff00ff"/>
            </g>
            <g id="${navArrowId}" transform="rotate(0 32 32)" filter="url(#${idPrefix}-glow)" opacity="0.0">
              <path d="M32 12 L36 26 L32 23 L28 26 Z" fill="#0df"/>
              <circle cx="32" cy="32" r="2.2" fill="#0df"/>
            </g>
          </svg>
        </div>
        <div style="flex:1; min-width:0;">
          <div style="font-weight:1000; font-size:14px; color:#fff;">
            🧭 방향:
            <span style="color:#ff77ff">${azToCompassKR(mwAzDeg)}</span>
            <span style="color:#aaa; font-weight:700;">(${Math.round(norm360(mwAzDeg))}°)</span>
          </div>
          <div class="muted" style="margin-top:6px;">
            보라색 화살표 쪽이 <b>코어 방향</b>입니다.
          </div>
          <div class="card" style="padding:8px; margin-top:10px;">
            <div class="row-between">
              <div class="tiny">실시간 안내</div>
              <div class="tiny" id="${navTextId}" style="color:#0df; font-weight:900;">OFF</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function applyNavToPopup(idPrefix, mwAzDeg){
  const navArrow = document.getElementById(`${idPrefix}-navArrow`);
  const navText = document.getElementById(`${idPrefix}-navText`);
  if(!navArrow || !navText) return;

  if(!compassEnabled || lastHeadingDeg == null){
    navArrow.setAttribute("opacity", "0.0");
    navArrow.setAttribute("transform", "rotate(0 32 32)");
    navText.textContent = "OFF";
    navText.style.color = "#aaa";
    return;
  }

  const delta = signedDeltaDeg(mwAzDeg, lastHeadingDeg);
  const abs = Math.round(Math.abs(delta));
  navArrow.setAttribute("opacity", "1.0");
  navArrow.setAttribute("transform", `rotate(${delta} 32 32)`);

  if(abs < 5){
    navText.textContent = "정면 ✅";
    navText.style.color = "#0f0";
  } else {
    navText.textContent = (delta > 0) ? `오른쪽 ${abs}°` : `왼쪽 ${abs}°`;
    navText.style.color = "#0df";
  }
}

function updatePopupNavIfAny(){
  if(window.__lastPopupCompassPrefix && lastMWAzDeg != null){
    applyNavToPopup(window.__lastPopupCompassPrefix, lastMWAzDeg);
  }
}

// =========================
// Analyze / popup logic
// =========================
const KST = 'Asia/Seoul';
const dateInput = $('obs-date');
const slider = $('obs-time');
const minAlt = () => Number($('min-alt').value);
let zone = KST;
let current = null;
let analysisId = 0, rankingId = 0;
let marker, coreLine;
const forecasts = new Map();
const knownZones = new Map();
const korea = (lat, lng) => lat >= 33 && lat <= 38.7 && lng >= 125 && lng <= 130;

function inRange(date, z) {
  const today = Night.local(Date.now(), z).date;
  return date >= Night.shift(today, -1) && date <= Night.shift(today, 14);
}

function cacheForecast(key, pack) {
  if (forecasts.size >= 100) forecasts.delete(forecasts.keys().next().value);
  forecasts.set(key, {pack, ts:Date.now()});
}

function pointKey({lat, lng}) { return lat.toFixed(5) + ',' + lng.toFixed(5); }
function forecastKey(point, date) { return pointKey(point) + '/' + date; }
function cached(point, date) {
  const item = forecasts.get(forecastKey(point, date));
  return item && Date.now()-item.ts < 600000 ? item.pack : null;
}

// Open-Meteo supplies UTC seconds even with timezone=auto. Always request
// the morning after the chosen evening. Batch nearby candidates in one call.
async function fetchPacks(points, date, zoneOnly=false) {
  const query = new URLSearchParams({
    latitude:points.map(p => p.lat).join(','), longitude:points.map(p => p.lng).join(','),
    timezone:'auto', timeformat:'unixtime', wind_speed_unit:'ms',
    hourly:zoneOnly ? 'cloud_cover' :
      'cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,temperature_2m,dew_point_2m,wind_speed_10m',
    ...(zoneOnly ? {forecast_days:1} : {start_date:date, end_date:Night.shift(date, 1)})
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8500);
  try {
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, {signal:controller.signal});
    if (!response.ok) return;
    const data = await response.json();
    const records = Array.isArray(data) ? data : [data];
    if (records.length !== points.length) return;
    records.forEach((r, i) => {
      const point = points[i];
      if (r?.timezone) {
        try {
          Night.local(Date.now(), r.timezone);
          knownZones.set(pointKey(point), r.timezone);
        } catch { /* Fall back to a visibly labelled time zone. */ }
      }
      if (!zoneOnly && r?.hourly?.time?.length && r.hourly.cloud_cover?.some(Number.isFinite)) {
        cacheForecast(forecastKey(point, date), {
          hourly:r.hourly, elevation:Number.isFinite(r.elevation) ? r.elevation : null
        });
      }
    });
  } catch (err) {
    console.warn('예보를 불러올 수 없습니다.', err.message);
  } finally {
    clearTimeout(timeout);
  }
}

function setTime(t) {
  $('time-text').textContent = t.label;
  $('mobile-night').textContent = t.date.slice(5).replace('-', '/') + ' · ' + t.clock;
  slider.setAttribute('aria-valuetext', t.label);
}

function setMode(text, ok=false) {
  $('mode-badge').textContent = text;
  $('mode-badge').className = 'mode-badge ' + (ok ? 'mode-weather' : 'mode-no-weather');
}

function updateDateControls() {
  $('prev-night').disabled = dateInput.value <= dateInput.min;
  $('next-night').disabled = dateInput.value >= dateInput.max;
  $('btn-simulate').disabled = !inRange(dateInput.value, KST);
  $('btn-simulate').textContent = $('btn-simulate').disabled ? '국내 비교 · 예보 기간 외' : '국내 관측지 비교';
}

function slotIndex(rows, selection) {
  if (selection?.ms) {
    const i = rows.findIndex(r => r.ms === selection.ms);
    if (i >= 0) return i;
  }
  const i = rows.findIndex(r => r.clock === (selection?.clock || '22:00'));
  return i < 0 ? rows.findIndex(r => r.clock === '03:00') : i;
}

function updateSlider(rows, selection) {
  slider.max = rows.length-1;
  slider.value = Math.max(0, slotIndex(rows, selection));
  setTime(rows[slider.value]);
}

function collapsePanel() {
  if (innerWidth <= 768) {
    $('ui-panel').classList.add('collapsed');
    $('ui-panel').scrollTop = 0;
    $('mobile-toggle').setAttribute('aria-expanded','false');
  }
}

function stopRanking() {
  rankingId++;
  $('progress-container').style.display = 'none';
  $('simulate-msg').style.display = 'none';
  $('rank-box').style.display = 'none';
  updateDateControls();
}

async function analyzeData(lat, lng, name=null, selection=null) {
  const date = dateInput.value;
  if (!date || !dateInput.validity.valid) { dateInput.reportValidity(); return; }
  const id = ++analysisId;
  const point = {lat, lng, name};
  const key = pointKey(point);
  const fallbackZone = korea(lat, lng) ? KST : 'UTC';
  const maybeZone = knownZones.get(key) || fallbackZone;
  const previousTime = current?.rows?.[slider.value] || current?.selection || Night.slots(date,zone)[slider.value];
  const requested = selection || {clock:previousTime?.clock};
  current = {...point, selection:requested};
  if (marker) map.removeLayer(marker);
  if (coreLine) map.removeLayer(coreLine);
  lastMWAzDeg = null;
  updateCompassPanelUI();
  collapsePanel();
  marker = L.marker([lat,lng], {
    icon:L.divIcon({className:'active-pin',iconSize:[14,14],iconAnchor:[10,10],popupAnchor:[0,-16]}),
    zIndexOffset:1000, title:'선택한 장소'
  }).addTo(map);
  marker.bindPopup('관측 조건 확인 중…', {
    minWidth:230, maxWidth:330, autoPanPaddingTopLeft:[12,12],
    autoPanPaddingBottomRight:innerWidth <= 768 ? [12,72] : [364,12]
  }).openPopup();
  setMode('현지 시각과 예보 확인 중…');
  $('best-date-box').textContent = '관측 조건 확인 중…';
  if (inRange(date, maybeZone)) {
    if (!cached(point, date)) await fetchPacks([point], date);
  } else if (!knownZones.has(key) && !korea(lat,lng)) {
    await fetchPacks([point], date, true);
  }
  if (id !== analysisId) return;
  zone = knownZones.get(key) || fallbackZone;
  const uncertain = !knownZones.has(key) && fallbackZone === 'UTC';
  const pack = cached(point, date);
  const rows = Night.scan({date, zone, lat, lng, minAlt:minAlt(), pack});
  const count = rows.filter(r => r.weather).length;
  const best = Night.bestWindow(rows, count > 0);
  const latest = current.selection;
  current = {...point, date, rows, best, pack, count, uncertain};
  $('zone-name').textContent = uncertain ? 'UTC · 현지 시간대 미확인' : zone;
  updateSlider(rows, latest);
  setMode(count === rows.length ? '시간별 예보 반영' : count ? '일부 시간 예보 누락' :
    inRange(date, zone) ? '예보 미수신 · 구름 제외' : '예보 기간 외 · 구름 제외', count === rows.length);
  if (marker.isPopupOpen()) drawResult();
  else marker.once('popupopen', () => { if (id === analysisId) drawResult(); });
  compareNights(current);
}

function metric(v, units, digits=0) {
  return Number.isFinite(v) ? v.toFixed(digits) + units : '—';
}

function timeline(rows, index) {
  const start = rows.findIndex(r => r.clock >= '16:00');
  const morning = rows.findIndex(r => r.date !== rows[0].date && r.clock >= '08:00');
  const end = morning < 0 ? rows.length-1 : morning;
  const strip = rows.slice(start, end+1);
  const ticks = ['16:00','20:00','00:00','04:00','08:00'].map(clock => {
    const i = strip.findIndex(r => r.clock === clock);
    if (i < 0) return '';
    return `<span style="left:${100*i/(strip.length-1)}%">${clock === '00:00' ? '자정' : clock.slice(0,2)+'시'}</span>`;
  }).join('');
  const bars = strip.map((r, i) => {
    const tone = r.sun > -18 ? 'light' : r.alt < minAlt() ? 'low' :
      r.score < 50 ? 'poor' : !r.weather ? 'unknown' : r.score >= 75 ? 'great' : 'fair';
    return `<span class="${tone} ${i+start===index?'chosen':''}" style="--h:${Math.max(12,r.score)}%" title="${r.label} · ${r.score}점"></span>`;
  }).join('');
  return `<div class="plot" data-start="${start}" data-end="${end}">${bars}</div>
    <div class="scale plot-scale">${ticks}</div>
    <div class="plot-key"><span>추천</span><span>가능</span><span>예보 없음</span><span>미달</span><span>낮·박명</span></div>`;
}

function drawResult() {
  const {lat,lng,name,rows,best,pack,uncertain,count,date} = current;
  const index = Number(slider.value);
  const r = rows[index], w = r.weather, peak = best && rows[best.peak];
  const status = count === rows.length ? '예보 반영 추천 시간' : count ? '일부 예보만 반영' :
    inRange(date,zone) ? '예보 미수신 · 천문 후보' : '예보 기간 외 · 천문 후보';
  const dir = azToCompassKR(r.az) + ' ' + Math.round(r.az)%360 + '°';
  const prefix = 'direction-' + analysisId;
  window.__lastPopupCompassPrefix = prefix;
  lastMWAzDeg = r.alt >= 0 ? r.az : null;
  if (coreLine) map.removeLayer(coreLine);
  if (lastMWAzDeg !== null) {
    const theta = r.az * Math.PI/180;
    const dy = 0.5 * Math.cos(theta), dx = 0.5 * Math.sin(theta) / Math.cos(lat * Math.PI/180);
    coreLine = L.polyline([[lat,lng],[lat+dy,lng+dx]], {color:'#ff8dd1',weight:3,dashArray:'5,8',interactive:false}).addTo(map);
  }
  const span = best && (rows[best.start].label + (best.end===best.start ? ' 한 시점' : ' – ' + rows[best.end].label));
  const barrier = !rows.some(t => t.sun <= -18) ? '천문학적 밤이 없습니다' :
    !rows.some(t => t.sun <= -18 && t.alt >= minAlt()) ? '어두운 시간에 코어가 낮습니다' :
    count && count < rows.length ? '확인된 예보에서 추천 구간 없음' : '추천 조건에 맞는 시간이 없습니다';
  const light = r.light;
  const risk = w && w.wind !== null && windPenalty(w.wind,pack.elevation) >= 4;
  const dew = w && w.temp !== null && w.dew !== null && w.temp-w.dew <= 2;
  const phase = ['🌑','🌒','🌓','🌔','🌕','🌖','🌗','🌘'][Math.round(Astronomy.MoonPhase(new Date(r.ms))/45)%8];
  const moon = r.moonAlt <= 0 ? '지평선 아래' : r.moonLoss >= 20 ? '간섭 큼' : r.moonLoss >= 6 ? '간섭 주의' : '영향 적음';
  const timeZone = uncertain ? 'UTC · 현지 시간대 미확인' : escapeHtml(zone);
  const el = document.createElement('article');
  el.className = 'result';
  el.innerHTML = `
    <h2>${escapeHtml(name || '선택한 관측지')}</h2>
    <div class="meta">${date} 밤 · ${timeZone}</div>
    <div class="peak">
      <div class="row-between"><b>${status}</b>
        ${peak ? `<strong>${peak.score}점</strong>` : ''}</div>
      <div class="interval">${span || barrier}</div>
      ${peak ? `<button id="jump-peak">최적 ${peak.label} · ${azToCompassKR(peak.az)} ${Math.round(peak.az)%360}° 보기</button>` : ''}
    </div>
    <div class="result-time">
      <button data-step="-1" aria-label="15분 전" ${index===0?'disabled':''}>‹</button>
      <div><strong>${r.label}</strong> · ${r.score}점${w?'':' (참고)'}<br>${r.reason}</div>
      <button data-step="1" aria-label="15분 후" ${index===rows.length-1?'disabled':''}>›</button>
    </div>
    ${timeline(rows,index)}
    <dl>
      <dt>은하수 중심</dt><dd>${dir} · 고도 ${metric(r.alt,'°',1)}</dd>
      <dt>태양 고도</dt><dd>${metric(r.sun,'°',1)} · ${r.sun <= -18 ? '천문학적 밤' : r.sun >= 0 ? '낮' : '박명'}</dd>
      <dt>달 밝은 면</dt><dd>${phase} ${metric(r.fraction*100,'%')} · ${moon}</dd>
      <dt>구름</dt><dd>${w ? `전체 ${metric(w.total,'%')} · 상층 ${metric(w.high,'%')}` : '예보 없음 · 구름 제외'}</dd>
      <dt>광해 추정</dt><dd>${light.penalty >= 5 ? escapeHtml(light.name)+' 방면 영향 주의' : '주변 광원 확인 필요'}</dd>
      ${risk || dew ? `<dt>촬영 주의</dt><dd class="risk">${[risk?'바람 흔들림':'',dew?'렌즈 결로':''].filter(Boolean).join(' · ')}</dd>` : ''}
    </dl>
    <details class="popup-details">
      <summary class="popup-summary">달·날씨 상세 정보</summary>
      <div class="popup-details-content">
        달 고도 ${metric(r.moonAlt,'°',1)} · 코어와 각거리 ${metric(r.gap,'°')}<br>
        하층운 ${metric(w?.low,'%')} · 중층운 ${metric(w?.mid,'%')}<br>
        기온 ${metric(w?.temp,'°C',1)} · 이슬점 ${metric(w?.dew,'°C',1)}<br>
        풍속 ${metric(w?.wind,' m/s',1)} · 해발 ${metric(pack?.elevation,' m')}<br>
        ${lat.toFixed(5)}, ${lng.toFixed(5)} · 최소 고도 ${minAlt()}°<br>
        <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> 시간별 예보 · 15분 보간
      </div>
    </details>
    ${r.alt >= 0 ? `<details class="popup-details"><summary class="popup-summary">은하수 방향 보기</summary>
      <div class="popup-details-content">${buildCompassSvgHtml(prefix,r.az)}</div></details>` : ''}
    <div class="result-actions"><button id="save-spot">장소 저장</button><button id="save-image">이미지 저장</button></div>
    <div class="meta">점수는 관측 적합도이며 성공 확률과 다릅니다.</div>`;
  const popup = marker.getPopup();
  const previous = popup.getElement()?.querySelector('.result');
  el.querySelectorAll('details').forEach((d,i) => {
    d.open = !!previous?.querySelectorAll('details')[i]?.open;
    d.addEventListener('toggle', () => popup.update());
  });
  el.querySelector('#jump-peak')?.addEventListener('click', () => selectSlot(best.peak));
  el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => selectSlot(index+Number(b.dataset.step)));
  const plot = el.querySelector('.plot');
  plot.onclick = e => {
    const start = Number(plot.dataset.start), end = Number(plot.dataset.end);
    selectSlot(start+clamp(Math.floor((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*(end-start+1)),0,end-start));
  };
  el.querySelector('#save-spot').onclick = e => saveFavorite(e,lat,lng,name);
  el.querySelector('#save-image').onclick = e => capturePopup(e,e.currentTarget);
  L.DomEvent.disableClickPropagation(el);
  el.addEventListener('click', e => e.stopPropagation());
  marker.setPopupContent(el);
  if (!marker.isPopupOpen()) marker.openPopup();
  updatePopupNavIfAny();
  updateCompassPanelUI();
}

function selectSlot(index) {
  slider.value = index;
  const rows = current?.rows || Night.slots(dateInput.value, zone);
  setTime(rows[slider.value]);
  if (current?.rows) drawResult();
}

async function compareNights(point) {
  const {lat, lng, date} = point;
  const id = analysisId;
  const box = $('best-date-box');
  box.textContent = '30일간의 밤을 비교하고 있습니다…';
  const options = [];
  for (let i=0; i<30; i++) {
    if (i%3 === 0) await new Promise(resolve => setTimeout(resolve, 8));
    if (id !== analysisId) return;
    const day = Night.shift(date,i);
    if (day > dateInput.max) break;
    const rows = Night.scan({lat,lng,date:day,zone,minAlt:minAlt(),quick:true});
    const best = Night.bestWindow(rows);
    if (best) options.push({day, peak:rows[best.peak], length:best.end-best.start});
  }
  options.sort((a,b) => b.peak.score-a.peak.score || b.length-a.length);
  box.replaceChildren();
  if (!options.length) box.textContent = '이 기간에 조건을 충족하는 밤이 없습니다.';
  for (const {day,peak} of options.slice(0,3)) {
    const button = document.createElement('button');
    button.className = 'row-between';
    button.innerHTML = `<b>${day.slice(5).replace('-', '/')} 밤</b><span>${peak.label}</span><strong>${peak.score}점</strong>`;
    button.onclick = () => changeDate(day,peak);
    box.append(button);
  }
}

window.capturePopup = function(ev, btnElement) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }

  if (typeof html2canvas !== 'function') {
    showCustomAlert('이미지 저장 도구를 불러오지 못했습니다. 연결을 확인해 주세요.');
    return;
  }
  const popupEl = btnElement.closest('.result');
  if (!popupEl) return;

  popupEl.addEventListener('click', (e) => { e.stopPropagation(); }, { once: true });

  const originalText = btnElement.innerText;
  btnElement.innerText = "이미지 저장 중...";
  btnElement.style.pointerEvents = "none";

  html2canvas(popupEl, {
    backgroundColor: "#0c1624",
    scale: 2,
    useCORS: true,
    onclone(doc) {
      const content = doc.querySelector('.leaflet-popup-content');
      if (content) {
        content.style.maxHeight = 'none';
        content.querySelector('.result').style.padding = '12px';
        content.style.setProperty('width', '340px', 'important');
        content.scrollTop = 0;
        content.querySelector('.result-actions')?.remove();
      }
    }
  }).then(canvas => {
    const dateStr = document.getElementById('obs-date').value;
    const link = document.createElement('a');
    link.download = `MilkyWay_result_${dateStr}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

    btnElement.innerText = originalText;
    btnElement.style.pointerEvents = "auto";
  }).catch(err => {
    showCustomAlert("이미지 저장 중 오류가 발생했습니다.");
    btnElement.innerText = originalText;
    btnElement.style.pointerEvents = "auto";
    console.error(err);
  });
};
const fixedSpots = [
  { region: "강원", name: "강릉 안반데기", address: "강원 강릉시 왕산면 안반데기길", lat: 37.6150, lng: 128.8230 },
  { region: "강원", name: "평창 육백마지기", address: "강원 평창군 미탄면 회동리", lat: 37.4217, lng: 128.5408 },
  { region: "강원", name: "영월 별마로천문대", address: "강원 영월군 영월읍 천문대길 397", lat: 37.1856, lng: 128.4615 },
  { region: "강원", name: "정선 문치재", address: "강원 정선군 임계면 문치재길", lat: 37.4560, lng: 128.8020 },
  { region: "강원", name: "태백 함백산", address: "강원 태백시 창죽동", lat: 37.1611, lng: 128.9183 },
  { region: "강원", name: "태백 매봉산 바람의언덕", address: "강원 태백시 매봉산 일대", lat: 37.2180, lng: 128.9810 },
  { region: "강원", name: "화천 조경철천문대", address: "강원 화천군 사내면", lat: 38.1250, lng: 127.4610 },
  { region: "경북", name: "영양 국제밤하늘보호공원", address: "경북 영양군 수비면 수하리", lat: 36.7800, lng: 129.2050 },
  { region: "경북", name: "청송 주왕산 국립공원", address: "경북 청송군 주왕산면", lat: 36.3940, lng: 129.1660 },
  { region: "충청", name: "제천 덕주산성", address: "충북 제천시 수산면 덕주사길", lat: 36.8580, lng: 128.1050 },
  { region: "충청", name: "부여 성흥산성", address: "충남 부여군 성흥로", lat: 36.2570, lng: 126.9030 },
  { region: "충청", name: "태안 운여해변", address: "충남 태안군 남면 원청리", lat: 36.5510, lng: 126.3320 },
  { region: "경기", name: "가평 화악터널 쌈지공원", address: "경기 가평군 북면 적목리", lat: 37.9960, lng: 127.5260 },
  { region: "경기", name: "양평 벗고개터널", address: "경기 양평군 양서면 목왕리", lat: 37.5340, lng: 127.3870 },
  { region: "경기", name: "연천 당포성", address: "경기 연천군 미산면 동이리", lat: 38.0130, lng: 126.9490 },
  { region: "경기", name: "연천 재인폭포", address: "경기 연천군 전곡읍 전곡리", lat: 38.0740, lng: 127.1370 },
  { region: "경기", name: "파주 감악산 출렁다리", address: "경기 파주시 적성면 감악산로", lat: 37.9420, lng: 126.9600 },
  { region: "경기", name: "파주 임진강변 야영지", address: "경기 파주시 문산읍 임진강변 일대", lat: 37.8880, lng: 126.7640 },
  { region: "전북", name: "무주 적상산 전망대", address: "전북 무주군 적상면", lat: 35.9550, lng: 127.6910 },
  { region: "전남", name: "고흥 해안 절벽", address: "전남 고흥군 도화면 일대", lat: 34.5150, lng: 127.3360 },
  { region: "경남", name: "합천 황매산", address: "경남 합천군 황매산 일대", lat: 35.5820, lng: 127.9750 }
];

function openBeginnerSpot(spot){
  map.setView([spot.lat, spot.lng], Math.max(map.getZoom(), 10));
  analyzeData(spot.lat, spot.lng, spot.name);
  if(window.innerWidth <= 768) document.getElementById('ui-panel').classList.add('collapsed');
}

function renderBeginnerSpotList(){
  const select = document.getElementById('beginner-spot-select');
  if(!select) return;

  const regions = [...new Set(fixedSpots.map(spot => spot.region || '추천'))];
  select.innerHTML = '<option value="">추천 관측지 선택...</option>' + regions.map(region => {
    const options = fixedSpots
      .map((spot, index) => ({ spot, index }))
      .filter(item => (item.spot.region || '추천') === region)
      .map(item => '<option value="' + item.index + '">' + escapeHtml(item.spot.name) + '</option>')
      .join('');
    return '<optgroup label="' + escapeHtml(region) + '">' + options + '</optgroup>';
  }).join('');

  select.addEventListener('change', () => {
    if (select.value === '') return;
    const spot = fixedSpots[Number(select.value)];
    if(spot) openBeginnerSpot(spot);
  });
}

function renderBeginnerSpotMarkers(){
  const icon = L.divIcon({
    className: '',
    html: '<div class="beginner-spot-marker">&#9733;</div>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14]
  });

  fixedSpots.forEach((spot) => {
    const spotMarker = L.marker([spot.lat, spot.lng], {
      icon,
      title: spot.name,
      zIndexOffset: 400
    }).addTo(map);

    spotMarker.bindTooltip(spot.name, {
      direction: 'top',
      offset: [0, -12],
      opacity: 0.9
    });

    spotMarker.on('click', () => openBeginnerSpot(spot));
  });
}

renderBeginnerSpotMarkers();
renderBeginnerSpotList();

function generateKoreaGrid(stepDeg=0.55){
  const minLat=34.6, maxLat=38.6;
  const minLng=126.0, maxLng=129.8;
  const pts = [];
  let idx=0;
  for(let lat=minLat; lat<=maxLat; lat+=stepDeg){
    for(let lng=minLng; lng<=maxLng; lng+=stepDeg){
      pts.push({
        name: `GRID-${++idx}`,
        lat: +(lat.toFixed(4)),
        lng: +(lng.toFixed(4)),
        isGrid:true
      });
    }
  }
  return pts;
}

$('btn-simulate').addEventListener('click', async () => {
  stopRanking();
  const id = rankingId;
  const date = dateInput.value;
  if (!inRange(date,KST)) return;
  const msg = $('simulate-msg'), box = $('rank-box');
  const base = myLocation || current;
  const floor = minAlt();
  $('btn-simulate').disabled = true;
  msg.style.display = 'block';
  msg.textContent = '국내 후보의 시간대와 예보를 비교하고 있습니다…';
  $('progress-container').style.display = 'block';
  $('progress-bar').style.width = '0%';
  const candidates = [...fixedSpots, ...generateKoreaGrid()];
  const rough = [];
  const results = [];
  let missing = 0;
  try {
    for (const [index,spot] of candidates.entries()) {
      if (id !== rankingId) return;
      const rows = Night.scan({...spot, date, zone:KST, minAlt:floor, quick:true});
      const win = Night.bestWindow(rows);
      if (win) {
        const km = base ? haversineKm(spot.lat,spot.lng,base.lat,base.lng) : null;
        rough.push({...spot, km, rank:rows[win.peak].score-distancePenaltyKm(km)});
      }
      if (index%5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (id !== rankingId) return;
    rough.sort((a,b) => b.rank-a.rank);
    const targets = [...rough.filter(p=>!p.isGrid), ...rough.filter(p=>p.isGrid).slice(0,18)];
    for (let i=0; i<targets.length; i+=10) {
      if (id !== rankingId) return;
      const batch = targets.slice(i,i+10);
      const needed = batch.filter(p => !cached(p,date));
      if (needed.length) await fetchPacks(needed,date);
      if (id !== rankingId) return;
      for (const point of batch) {
        const pack = cached(point,date);
        if (!pack) { missing++; continue; }
        const elev = pack.elevation;
        if (point.isGrid && (elev === null || elev < 3)) continue;
        const rows = Night.scan({...point,date,zone:KST,minAlt:floor,pack,quick:true});
        const win = Night.bestWindow(rows,true);
        if (!win) continue;
        const peak = rows[win.peak];
        const rank = peak.score - distancePenaltyKm(point.km) - windPenalty(peak.weather.wind,elev)
          + elevationBonus(elev) - elevationPenaltyForAccess(elev,point.isGrid)
          - lowElevationSeaLikePenalty(elev,point.isGrid);
        if (rank > 0) results.push({...point,peak,rank,elev});
      }
      $('progress-bar').style.width = Math.round((i+batch.length)*100/targets.length)+'%';
    }
    if (id !== rankingId) return;
    results.sort((a,b) => b.rank-a.rank);
    box.replaceChildren();
    msg.textContent = (results.length ?
      '표시 점수는 관측 적합도입니다. 순위에는 해발·풍속' +
      (base ? (myLocation ? '·저장한 내 위치' : '·선택 지점') + '에서의 직선거리' : '') +
      '도 반영합니다. 격자 후보는 출입 가능 여부를 확인하세요.' :
      '추천 가능한 관측지가 없습니다.') + (missing ? ` 예보 미수신 ${missing}곳 제외.` : '');
    box.style.display = 'block';
    for (const spot of results.slice(0,8)) {
      const button = document.createElement('button');
      const name = spot.isGrid ? `격자 후보 ${spot.lat}, ${spot.lng}` : spot.name;
      button.innerHTML = `<span class="row-between"><b>${escapeHtml(name)}</b><strong>${spot.peak.score}점</strong></span>
        <span>${spot.peak.label} · ${metric(spot.elev,'m')} · ${metric(spot.peak.weather.wind,'m/s',1)}
        ${spot.km===null ? '' : ' · '+metric(spot.km,'km')}</span>`;
      button.onclick = () => {
        map.setView([spot.lat,spot.lng],11);
        analyzeData(spot.lat, spot.lng, name, spot.peak);
      };
      box.append(button);
    }
  } finally {
    if (id === rankingId) {
      $('progress-container').style.display = 'none';
      updateDateControls();
    }
  }
});


// =========================
// UI controls
// =========================
document.getElementById('map-theme').addEventListener('change', function(e){
  map.removeLayer(currentBaseLayer);
  currentBaseLayer = e.target.value === 'dark' ? darkLayer : (e.target.value === 'satellite' ? satelliteLayer : standardLayer);
  currentBaseLayer.addTo(map);
});

document.getElementById('light-pollution-toggle').addEventListener('change', function(e){
  e.target.checked ? lightPollutionLayer.addTo(map) : map.removeLayer(lightPollutionLayer);
});

document.getElementById('lp-opacity').addEventListener('input', function(e){
  lightPollutionLayer.setOpacity(e.target.value);
  document.getElementById('opacity-val').innerText = Math.round(e.target.value * 100);
});

function changeDate(date, selection=null) {
  if (!date || date < dateInput.min || date > dateInput.max) {
    dateInput.value = current?.date || Night.local(Date.now(),zone).date;
    return;
  }
  const desired = selection || current?.rows?.[slider.value] || current?.selection ||
    {clock:$('time-text').textContent.slice(-5)};
  dateInput.value = date;
  stopRanking();
  if (current) analyzeData(current.lat,current.lng,current.name,desired);
  else {
    updateSlider(Night.slots(date,zone),desired);
    setMode(inRange(date,zone) ? '장소 선택 시 예보 확인' : '예보 기간 외 · 구름 제외');
  }
}

$('prev-night').onclick = () => changeDate(Night.shift(dateInput.value,-1));
$('next-night').onclick = () => changeDate(Night.shift(dateInput.value,1));
$('btn-today').onclick = () => changeDate(Night.local(Date.now(),zone).date);
dateInput.onchange = () => changeDate(dateInput.value);
$('min-alt').onchange = () => changeDate(dateInput.value);
slider.oninput = () => {
  if (!dateInput.value) return;
  const t = (current?.rows || Night.slots(dateInput.value,zone))[slider.value];
  if (t) {
    setTime(t);
    if (current && !current.rows) current.selection = t;
  }
};
slider.onchange = () => {
  if (current?.rows) {
    collapsePanel();
    drawResult();
  }
};
map.on('click', e => {
  const {lat,lng} = e.latlng.wrap();
  if (Math.abs(lat) > 85) return;
  analyzeData(lat,lng);
});
changeDate(Night.local(Date.now(),zone).date,{clock:'22:00'});
