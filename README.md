# 🌌 은하수 관측 계산기 Pro Max

관측지와 날짜를 선택하면 은하수 중심부가 보이는 방향, 고도와 관측하기 좋은 시간을 표시하는 정적 웹 앱입니다. 관측 적합도는 0~100점의 비교용 지수입니다. 예를 들어 80점을 관측 성공 확률 80%로 해석할 수 없습니다.

## 관측 계획 세우기

1. 관측을 시작할 날짜를 고르고 지도를 누릅니다. 추천 관측지, 지명, 좌표(예시 `38.09, 127.07`), 저장한 장소도 사용할 수 있습니다.
2. 능선이 시야를 가리면 코어 최소 고도를 기본값 10°보다 높입니다. 현지 정오부터 다음 날 정오 직전까지 15분 간격으로 계산합니다. 자정 이후는 ‘다음 날’로 구분합니다.
3. 결과에서 최적 시각 버튼을 누르면 그때의 고도와 방위각, 달과 구름 상태가 나타납니다. 그래프를 누르거나 좌우 버튼으로도 시각을 바꿀 수 있습니다. 시간대는 관측지 기준입니다. 해외 시간대 확인에 실패하면 UTC라고 표시합니다.
4. ‘좋은 밤 찾기’는 선택일부터 최대 30일 중 천문 조건과 도시 광해 추정 기준 상위 3개 밤을 보여줍니다. 예보가 없는 날짜와 공정하게 비교하기 위해 이 목록은 구름을 제외합니다. 날짜를 누르면 해당 날짜의 예보를 별도로 요청합니다.
5. ‘국내 관측지 비교’는 지정 장소와 격자 후보를 평가합니다. 표시 점수는 지도와 같고, 정렬에는 해발·바람·직선거리도 쓰입니다. 거리 기준은 저장한 내 위치 또는 비교를 시작할 때 선택한 지점입니다. 후보의 실제 도로, 출입 가능 여부와 주변 조명은 현장에서 확인해야 합니다.

## 계산과 한계

- [Astronomy Engine v2.1.19](https://github.com/cosinekitty/astronomy/tree/v2.1.19/source/js)로 태양·달의 관측자 기준 위치와 월상을 구합니다. 은하 중심은 Sgr A*의 J2000 좌표(적경 266.4168°, 적위 −29.0078°)를 관측일의 지평 좌표로 회전합니다. 달과 코어의 구면 각거리, 달의 고도와 밝은 면의 비율을 함께 고려합니다.
- [미 해군천문대의 천문박명 정의](https://aa.usno.navy.mil/faq/RST_defs)에 따라 태양 중심의 기하학적 고도 −18° 이하, 코어가 설정 고도 이상인 시각만 평가합니다. 달과 코어의 겉보기 고도에는 표준 대기 굴절을 적용합니다.
- 코어 고도에 따른 기본 점수에서 달빛, 구름, 도시 광해 추정치를 차감합니다. 75점 이상은 추천, 50점 이상은 관측 가능입니다. 최고점의 85% 이상이면서 50점 이상인 **최고점 주변의 연속 표본**만 묶습니다. 표시 시각은 구간의 첫 표본과 마지막 표본이며, 실측 경계에는 차이가 있습니다.
- [Open-Meteo](https://open-meteo.com/en/docs)의 시간별 예보를 선택일과 다음 날에 대해 요청합니다. 어제부터 오늘 기준 14일 뒤까지 요청하며, 실제 수신 범위는 모델과 지역에 따라 달라집니다. UTC 초 단위 시각으로 연결하고 인접한 값 사이를 선형 보간합니다. 전체 운량이 누락된 시각은 미확인입니다. 예보가 일부만 있으면 수신된 시각만 추천 후보에 넣고, 전혀 없으면 천문 참고 점수만 표시합니다. 예보는 10분간 메모리에 보관합니다.
- 광해는 국내 주요 도시 17곳의 거리·방향에 따른 근사치입니다. 지도 오버레이를 직접 샘플링하지 않습니다. 해외와 미등록 도시, 산악 차폐, 국지적 안개, 미세먼지, 주변 조명의 영향은 별도로 확인하세요.
- 위치와 즐겨찾기는 브라우저에 저장합니다. 서비스 사용 중 지도 타일 제공자, 지명 검색 시 Nominatim, 예보나 시간대 확인 시 Open-Meteo에 요청을 보냅니다. 휴대폰의 방향 센서는 기기 지원, 보정 상태, 자기장에 따라 오차가 있습니다.

## 실행과 검증

빌드나 패키지 설치 없이 저장소 루트에서 `python -m http.server 8000` 실행 후 [로컬 페이지](http://localhost:8000)를 엽니다. 정적 호스팅에도 그대로 배포할 수 있습니다. 위치·방향 권한은 HTTPS 또는 localhost에서 사용하세요. Leaflet 1.9.4와 html2canvas 1.4.1은 CDN에서 불러오며 Astronomy Engine의 MIT 라이선스는 배포 파일에 포함되어 있습니다.

```sh
node --check assets/app.js
node --test tests/night.test.js
```

## Milky Way observation planner

Choose the evening date and a location. Tap the peak time or the chart to inspect local conditions at 15-minute intervals. The score compares observing conditions for the Galactic Center. Weather-free estimates are labelled separately. The 30-night shortlist excludes weather, while domestic site rankings require forecast data. City light estimates cover selected Korean cities only. Serve the repository root as a static website and run the Node tests above.
