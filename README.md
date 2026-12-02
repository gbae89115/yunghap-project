# 루틴노트 (RoutineNote)

> 매일의 운동 루틴을 체크하고, GPS로 런닝을 기록하고, 한 달 동안의 운동을 보고서로 돌아보는 안드로이드 앱

융합프로젝트 팀 결과물 저장소입니다.

---

## 1. 앱 소개

루틴노트는 **운동 습관 만들기**를 돕는 앱입니다.

- 오늘 할 운동 루틴을 체크하고, 꾸준히 한 날을 캘린더와 연속 기록으로 보여 줍니다.
- 런닝을 할 때는 카카오 지도 위에 실제로 뛴 경로를 그리고, 거리·시간·페이스·칼로리를 기록합니다.
- 매월 1일 오전 8시에 "지난달 운동 기록이에요!" 알림으로 한 달 보고서를 보여 줍니다.

---

## 2. 주요 기능

| 화면 | 기능 |
| --- | --- |
| **시작하기** | 아이디 로그인 / 카카오 로그인, 첫 로그인 때 이름·성별·나이·키·몸무게 입력(BMI 결과 안내) |
| **오늘 루틴** | 오늘 할 운동 체크리스트, 처음 쓰는 사람을 위한 시작 가이드, 타이머·스톱워치, 완료하면 축하 화면과 연속 기록 |
| **캘린더** | 운동한 날 표시, 날짜를 누르면 그날 루틴 체크·운동일지 기록, 운동 알림 시간 설정 |
| **런닝 지도** | 카카오 지도에 내 위치·출발점·이동 경로 표시, 거리·시간·평균 페이스·칼로리(몸무게 기준), GPS 상태 표시, 지도 전체화면 |
| **월별 런닝 기록** | 달력에서 날짜를 누르면 그날 코스와 기록, 월 평균(횟수·총 거리·총 칼로리·평균 페이스) |
| **런닝 보고서** | 한 달 합계와 지난달 대비 변화, 한 번 달릴 때 평균, 가장 멀리 뛴 날의 코스 |
| **월간 운동 보고서** | 운동한 날·루틴 완수율·최장 연속, 종류별 운동 횟수, 예상 소모 칼로리, 운동일지 TOP 3, 체중 변화 |
| **다이어트 / BMI** | 체중 기록과 변화 그래프, BMI 계산, 다이어트 목표와 진행률 |
| **메뉴** | 칼로리 계산, 기초대사량 계산, 월별 런닝 기록·월간 운동 보고서 바로가기 |
| **마이페이지** | 운동 통계, 다크 모드, 내 기록 삭제, 회원탈퇴 (한 번 더 눌러야 실행되는 확인 버튼) |
| **알림** | 정한 시간 운동 알림, 러닝 중 알림창 기록 카드(거리·시간·페이스), 매월 1일 오전 8시 보고서 알림 |

### 사용성을 위해 신경 쓴 부분
- **다크 모드**: 모든 화면과 상태바·내비게이션바 색이 함께 바뀝니다.
- **인터넷이 없어도 화면 유지**: 디자인·아이콘·글꼴 파일을 앱 안에 넣어 두었고, 기록은 휴대폰에 먼저 저장됩니다.
- **서버 연결 안내**: 무료 서버가 깨어나는 동안 "서버에 연결하는 중이에요" 안내를 띄우고, 앱을 켜면 서버를 미리 깨워 둡니다.
- **권한 안내**: 위치·알림 권한을 거부하거나 GPS가 꺼져 있어도 앱이 멈추지 않고 한국어로 안내합니다.
- **글자 크기**: 모든 글자를 11px 이상으로 맞췄습니다.

---

## 3. 기술 구성

| 구분 | 사용 기술 |
| --- | --- |
| 앱 | Android (Java), WebView + JavaScript 연결(`RoutineNoteApp`), 포그라운드 서비스, AlarmManager |
| 화면 | HTML, JavaScript, Tailwind CSS, FullCalendar, Font Awesome, Pretendard 글꼴 |
| 지도 / 로그인 | 카카오 지도 API, 카카오 로그인 |
| 서버 | Node.js (Express), Render 배포 |
| 데이터베이스 | MySQL (Aiven) |
| 협업 | Git / GitHub (브랜치 → Pull Request → Merge) |

---

## 4. 팀원 역할

| 이름 | 담당 |
| --- | --- |
| **장정민** | UI/UX 디자인, Android 앱(WebView·알림·권한), 화면 디자인 통일, 월별 런닝 기록·보고서, 월간 운동 보고서 |
| **이해민** | 앱 기능(루틴·캘린더·다이어트·마이페이지 등 `app.js`), 러닝 중 알림 서비스 |
| **최진범** | 카카오 API(지도·로그인), 서버(Render)·DB(MySQL), GPS 기록 서버 저장, 회원탈퇴 처리 |

---

## 5. 실행 방법

### 앱 (Android)
1. 이 저장소를 내려받습니다.
   ```
   git clone https://github.com/gbae89115/yunghap-project.git
   ```
2. Android Studio에서 **`android` 폴더**를 엽니다.
3. Gradle 동기화가 끝나면 휴대폰을 연결하거나 에뮬레이터를 켜고 **▶ Run**을 누릅니다.
   - 최소 Android 7.0 (API 24)
   - 처음 런닝을 시작할 때 위치 권한을, 앱을 처음 켤 때 알림 권한을 묻습니다.

> 디자인·아이콘 파일(`assets/vendor`)을 다시 받아야 할 때는 저장소 맨 위 폴더에서
> `bash tools/download-vendor.sh` 를 실행합니다.

### 서버 (backend)
1. `backend` 폴더에서 패키지를 설치합니다.
   ```
   cd backend
   npm install
   ```
2. `backend/.env` 파일을 만들고 아래 항목을 채웁니다. (**실제 값은 저장소에 올리지 않습니다**)
   ```
   DB_HOST=
   DB_USER=
   DB_PASSWORD=
   DB_NAME=
   DB_PORT=
   KAKAO_REST_API_KEY=
   KAKAO_CLIENT_SECRET=
   KAKAO_REDIRECT_URI=
   KAKAO_ADMIN_KEY=
   ```
3. 서버를 실행합니다.
   ```
   node server.js
   ```

---

## 6. 폴더 구조

```
yunghap-project/
├─ android/                         안드로이드 앱 (Android Studio로 여는 폴더)
│  └─ app/src/main/
│     ├─ java/com/yunghap/routinenote/
│     │  ├─ MainActivity.java            WebView 화면, 웹 ↔ 앱 연결, 권한
│     │  ├─ RunTrackingService.java      러닝 중 알림 서비스
│     │  ├─ RunNotification.java         러닝 기록 알림 카드
│     │  ├─ WorkoutAlarmScheduler.java   운동 알림 예약
│     │  ├─ AlarmReceiver.java           운동 알림 표시
│     │  ├─ MonthlyReportScheduler.java  매월 1일 보고서 알림 예약
│     │  ├─ MonthlyReportReceiver.java   매월 1일 보고서 알림 표시
│     │  ├─ BootReceiver.java            휴대폰 재시작 후 알림 다시 예약
│     │  └─ NotificationHelper.java      알림 권한 확인·안내
│     └─ assets/                         앱 화면 (웹)
│        ├─ index.html                   전체 화면 구성
│        ├─ css/style.css                디자인
│        ├─ sw.js                        오프라인용 서비스 워커
│        ├─ vendor/                      Tailwind·아이콘·캘린더·글꼴
│        └─ js/
│           ├─ app.js                    루틴·캘린더·다이어트·마이페이지 등 주요 기능
│           ├─ kakao-map.js              카카오 지도, GPS 런닝 기록
│           ├─ api.js                    서버 연결, 카카오 로그인, 회원탈퇴
│           ├─ onboarding.js             첫 로그인 초기값 설정
│           ├─ guide.js                  처음 사용자 시작 가이드
│           ├─ net-status.js             인터넷·서버 연결 상태 안내
│           ├─ run-log.js                월별 런닝 기록, 런닝 보고서
│           └─ monthly-report.js         월간 운동 보고서
├─ backend/                         서버 (Node.js + Express)
│  └─ server.js
├─ tools/
│  └─ download-vendor.sh            디자인·아이콘 파일 내려받기
└─ archive/                         초기 개인별 시안
```
