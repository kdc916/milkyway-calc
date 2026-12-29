# 🌌 은하수 관측 계산기 2.0

관측지와 날짜를 선택하면 은하 중심 또는 반중심의 방향, 고도와 관측하기 좋은 시간을 표시하는 정적 웹 앱입니다. 관측 적합도는 0~100점의 비교용 지수입니다. 예를 들어 80점을 관측 성공 확률 80%로 해석할 수 없습니다.

## 관측 계획 세우기

1. 관측을 시작할 날짜를 고르고 지도를 누릅니다. 추천 관측지, 지명, 좌표(예시 `38.09, 127.07`), 저장한 장소도 사용할 수 있습니다.
2. ‘여름’은 궁수자리의 은하 중심을, ‘겨울’은 희미한 겨울 은하수의 한 지점인 은하 반중심을 추적합니다. 모드는 연중 선택할 수 있습니다. 두 모드의 점수는 각각의 촬영 여건을 나타내며, 대상 자체의 밝기는 다릅니다. 나무나 구조물이 가리면 최소 고도를 기본값 10°보다 높입니다. 현지 정오부터 다음 날 정오 직전까지 15분 간격으로 계산합니다. 자정 이후는 ‘다음 날’로 구분합니다.
3. 결과에서 최적 시각 버튼을 누르면 그때의 고도와 방위각, 달과 구름 상태가 나타납니다. 그래프를 누르거나 좌우 버튼으로도 시각을 바꿀 수 있습니다. 시간대는 관측지 기준입니다. 해외 시간대 확인에 실패하면 UTC라고 표시합니다.
4. ‘좋은 밤 찾기’는 선택일부터 최대 30일 중 천문 조건과 지형·광해 추정 기준 상위 3개 밤을 보여줍니다. 예보가 없는 날짜와 공정하게 비교하기 위해 이 목록은 구름을 제외합니다. 날짜를 누르면 해당 날짜의 예보를 별도로 요청합니다.
5. ‘다음 관측 후보’는 선택일 다음 날부터 최대 366일을 탐색합니다. 연간 달력에서는 1900~2100년의 밤을 연도별로 비교할 수 있습니다. 날짜는 관측 시작일입니다. 달력과 다음 후보는 구름 예보를 제외하며 수신한 능선과 야간 조명 자료를 반영합니다. 날짜를 선택하면 해당 시각으로 이동합니다.
6. ‘국내 관측지 비교’는 지정 장소와 격자 후보를 평가합니다. 대량의 지형 다운로드를 피하기 위해 순위는 도시 기반 광해 추정과 예보로 산출합니다. 후보를 누르면 현지 지형 및 야간 영상으로 다시 평가하므로 점수와 추천 구간이 달라질 수 있습니다. 순위에는 해발·바람·직선거리도 쓰입니다. 거리 기준은 저장한 내 위치 또는 비교를 시작할 때 선택한 지점입니다. 후보의 실제 도로, 출입 가능 여부와 주변 조명은 현장에서 확인해야 합니다.

## 계산과 한계

- [Astronomy Engine v2.1.19](https://github.com/cosinekitty/astronomy/tree/v2.1.19/source/js)로 태양·달의 관측자 기준 위치와 월상을 구합니다. 은하 중심은 Sgr A*의 J2000 좌표(적경 266.4168°, 적위 −29.0078°)를 관측일의 지평 좌표로 회전합니다. 은하 반중심은 은경 180°, 은위 0°입니다. 달과 대상의 구면 각거리, 달의 고도와 밝은 면의 비율을 함께 고려합니다.
- [미 해군천문대의 천문박명 정의](https://aa.usno.navy.mil/faq/RST_defs)에 따라 태양 중심의 기하학적 고도 −18° 이하, 대상이 설정 고도 이상이고 확인된 능선보다 높은 시각만 평가합니다. 달과 대상의 겉보기 고도에는 표준 대기 굴절을 적용합니다.
- 대상 고도에 따른 기본 점수에서 달빛, 구름, 광해 추정치를 차감합니다. 75점 이상은 추천, 50점 이상은 관측 가능입니다. 최고점의 85% 이상이면서 50점 이상인 **최고점 주변의 연속 표본**만 묶습니다. 표시 시각은 구간의 첫 표본과 마지막 표본이며, 실측 경계에는 차이가 있습니다.
- [Open-Meteo](https://open-meteo.com/en/docs)의 시간별 예보를 선택일과 다음 날에 대해 요청합니다. 어제부터 오늘 기준 14일 뒤까지 요청하며, 실제 수신 범위는 모델과 지역에 따라 달라집니다. UTC 초 단위 시각으로 연결하고 인접한 값 사이를 선형 보간합니다. 전체 운량이 누락된 시각은 미확인입니다. 예보가 일부만 있으면 수신된 시각만 추천 후보에 넣고, 전혀 없으면 천문 참고 점수만 표시합니다. 예보는 10분간 메모리에 보관합니다.
- 한국 인근 단기 예보는 [기상청 LDPS](https://open-meteo.com/en/docs/kma-api)와 [미국 GFS](https://open-meteo.com/en/docs/gfs-api)를 UTC로 맞춰 비교합니다. 두 모델의 운량은 평균하되 지상 안개는 LDPS 값을 씁니다. 한 모델만 수신한 시각은 그 값으로 평가합니다. GFS 실패 시 자동 예보를 요청하며, 독립된 두 모델의 일치도로 간주하지 않습니다.
- 신뢰도는 비교를 돕는 규칙입니다. 24시간 내 두 모델의 전체 운량 차이가 10%p 이하면 높음, 차이가 30%p 이상이거나 72시간을 넘으면 낮음, 그 사이에는 보통입니다. 72시간 이내에 한 모델만 있으면 비교 불가를 표시합니다. 지난 예보는 실황과 다릅니다.

## 지형과 야간 조명

- [Mapzen Terrarium](https://www.mapzen.com/blog/terrain-tile-service/) 표고 타일에서 2° 방위 간격으로 60m~20km를 표본 추출합니다. 3km까지는 30m 간격, 그 너머는 120m 간격입니다. 관측 높이 1.6m, 지구 곡률을 반영한 최대 고도각을 능선으로 사용합니다. 일부 표고가 없으면 해당 방향은 미확인입니다. 좁은 봉우리, 나무, 건물, 실제 카메라 높이, 데이터 해상도에 따른 오차가 있습니다.
- [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/)의 VIIRS Black Marble 2016 영상에서 관측지와 시선 좌우 12°, 0.5~50km 범위의 상대 밝기를 계산합니다. 가까운 광원과 정면의 광원에 더 큰 가중치를 둡니다. 0~100은 가공된 영상의 상대값입니다. 현재의 하늘 밝기, SQM이나 보틀 등급으로 환산할 수 없습니다. 미수신 시 국내 주요 도시 17곳의 방향과 거리로 추정합니다. 지도 위 기존 광해 오버레이는 별도 참고용입니다.
- 결과의 ‘관측 방향 능선과 야간 조명’에서 좌우 60° 단면을 비교합니다. 자동 분석을 끄면 최소 고도와 도시 추정만 사용합니다.

## 위성 지도와 연결

- [일본 기상청 히마와리](https://www.jma.go.jp/bosai/map.html#contents=himawari)의 전구 적외 B13 영상을 표시합니다. 촬영 시각은 한국 표준시입니다. 최근 영상과 약 30분·60분 전을 비교할 수 있고 10분마다 갱신합니다. 지도 중앙의 타일을 먼저 확인합니다. 영상이 지연되거나 빠지면 실제 표시 시각을 확인하세요. 원본 타일 경로는 [공개 웹 지도 형식](https://github.com/eggplants/jma-api-doc/blob/master/himawari.md)을 따르며 제공자의 변경에 영향을 받습니다.
- 위성 영상은 최근 구름 분포를 확인하는 보조 도구입니다. 지표 온도와 비슷한 구름을 구별하기 어려우며 선택한 미래 날짜의 점수와 분리합니다.
- 위치와 즐겨찾기는 브라우저에 저장합니다. 지명 검색은 Nominatim, 예보 및 시간대는 Open-Meteo, 지도·표고·조명·위성 타일은 각 제공자에게 요청합니다. 휴대폰 나침반은 절대 방향 센서와 권한이 필요합니다.

## 실행과 검증

빌드나 패키지 설치 없이 저장소 루트에서 `python -m http.server 8000` 실행 후 [로컬 페이지](http://localhost:8000)를 엽니다. 정적 호스팅에도 그대로 배포할 수 있습니다. 위치·방향 권한은 HTTPS 또는 localhost에서 사용하세요. Leaflet 1.9.4와 html2canvas 1.4.1은 CDN에서 불러오며 Astronomy Engine의 MIT 라이선스는 배포 파일에 포함되어 있습니다.

```sh
node --check assets/app.js
node --test tests/*.test.js
```

## Milky Way observation planner

Choose the evening date and a location. Tap the peak time or the chart to inspect local conditions at 15-minute intervals. Choose the Galactic Center or the fainter winter anticenter. Scores compare conditions for the selected target. Weather-free estimates are labelled separately. The 30-night shortlist excludes weather, while domestic site rankings require forecast data. The annual view excludes weather. The selected location uses terrain and 2016 night lights where available. Korean city estimates serve as a fallback. Recent Himawari infrared imagery is separate from forecast data. Serve the repository root as a static website and run the Node tests above.
