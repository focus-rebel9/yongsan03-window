# 12월 어느 비오는 날

비 오는 12월의 어느 날 저녁, 퇴근길 용산03 왼쪽 창가에서 바라본 도로를 기록한 웹 작품.

- 바로 보기: https://focus-rebel9.github.io/yongsan03-window/ (크롬이나 엣지)
- 인터넷 없이 보기: `npm run build` 후 `dist/index.html`을 연다 (한 장짜리 파일)
- 고치면서 보기: `npm install` 후 `npm run dev`
- 새로 묶기: `npm run build`
- 로직 시험: `npm test`

시점: 마우스를 움직이면 고개가 따라 움직이고, 마우스가 화면 밖으로 나가면 마지막으로 보던 곳을 계속 본다. 휴대폰에서는 손가락으로 화면을 민다.

속도: 가까운 차와 사람만 촘촘한 모형을 쓰고, 느린 기기에서는 해상도가 저절로 낮아진다 (`src/quality.js`).

## 분위기를 바꾸고 싶을 때

| 바꿀 것 | 파일 | 값 |
|---|---|---|
| 전체 밝기 | `src/post.js` | `uExp` |
| 습기 양, 닦인 자리 | `src/glass/glass.js` | `FOG` 셰이더의 `f`, `wipe(...)` |
| 비의 세기 | `src/glass/drops.js` | `this.rain` |
| 가게 이름과 색 | `src/world/atlas.js` | `SHOPS`, `BLADES` |
| 가게 밝기 | `src/world/buildings.js` | `ROOM` |
| 정류장, 구간 길이 | `src/ride.js` | `HALTS`, `LEN_A`, `LEN_B` |
| 차의 양과 속도 | `src/world/traffic.js` | `LANES`의 `gap`, `v` |
| 고개를 돌리는 폭 | `src/main.js` | `yaw`의 `0.62`(오른쪽), `0.52`(왼쪽), `tilt`의 `0.21` |
| 거리의 사람 수 | `src/world/traffic.js` | `WALKER_COUNT` |
| 소리 크기 | `src/audio.js` | `door`, `card`, `bellRing`의 `gain` |
| 엔진 녹음을 고르는 기준 | `src/voice.js` | `BusVoice` |
| 걷는 사람의 옷차림 | `src/world/people.js` | `WALKERS` |
| 차의 모양 | `src/world/cars.js` | `CARS` |
| 하차벨 모양과 글자, 색 | `src/bell.js` | `HALF`(윤곽), `paint()`(그림) |
| 앞자리 승객, 좌석 | `src/cabin.js` | `sit(...)`, `seat(...)` |

확인용 주소: `?skip&go&s=1000`(시작 화면 없이 1000m 지점부터), `&view=out`(유리 없이 창밖만)

## 소리의 출처

엔진, 문, 카드, 하차벨은 [Freesound](https://freesound.org)의 실제 녹음을 자르고, 이어 붙이고, 크기를 맞춰 썼다 (`src/sounds/`).

| 쓴 곳 | 녹음 | 만든 이 | 조건 |
|---|---|---|---|
| 비 오는 버스 안, 공기 브레이크 | [Bus Ambiance: Rainy Day 1](https://freesound.org/s/165113/) (서울) | ultradust | CC BY 4.0 |
| 하차벨 | [Ambience City Bus 13](https://freesound.org/s/30470/) (목포) | tweeterdj | CC BY 3.0 |
| 카드 찍는 소리 | [Sindang Station - Exit Gates and Refused Card](https://freesound.org/s/885708/) (서울 신당역) | kasparbossers | CC BY 4.0 |
| 엔진, 문 | [Bus doors open-close](https://freesound.org/s/396811/) | Jedo | CC0 |

프로그램(three.js)과 글꼴의 라이선스 전문은 `public/licenses.txt`에 있고, 공개 페이지에서도 열린다.

CC BY 녹음은 이 작품을 남에게 보일 때도 출처를 함께 남겨야 한다. 시작 화면 아래에 적어 두었다.

## 참고한 자료

버스 실내(1인석, 주황색 봉, 등받이 덮개와 광고)는 위키미디어 공용의 서울 마을버스 사진 `2008 Hyundai Global 900 21 seat inside.jpg`와 `Seoul bus interior front.jpg`를 보고 만들었다. 사진 자체는 들어 있지 않다.

하차벨은 실제 버스 사진에서 치수를 재어 만들었다. 정면 모습과 켜짐·꺼짐은 기초과학연구원 [Living in Korea](https://centers.ibs.re.kr/html/living_en/transport/bus-c-exit.html)(Richard Moore 촬영, 대전), 서울 버스에 달린 모습은 [취재대행소 왱](https://v.daum.net/v/2lKYTKPlgN)의 160번 버스 사진을 보았다. 사진 자체는 들어 있지 않다.

길 모양과 정류장, 버스 번호는 OpenStreetMap 자료(ODbL, © OpenStreetMap contributors)를 참고했다.
