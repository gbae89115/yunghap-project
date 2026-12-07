/* 월별 런닝 기록 · 지난달 런닝 보고서
   담당: 장정민 (UI/UX)
   - 런닝 기록(gpsLogs, app.js)을 월별로 모아 보여 준다
     · 날짜별: 달력에서 뛴 날을 고르면 아래에 그날 기록(코스 그림, 거리·시간·페이스·칼로리)
     · 월 평균: 그달 횟수·총 거리·총 칼로리·총 시간 + 한 번 달릴 때 평균
   - 지난달 보고서: 합계, 평균, 가장 길게 뛴 날, 그 전달과 비교
   - 매월 1일 오전 8시 알림(안드로이드)에 넣을 문장을 RoutineNoteApp.setMonthlyRunSummary 로 넘긴다 */

let runLogMonth = '';      // 보고 있는 달 'YYYY-MM'
let runLogSelectedDay = ''; // 고른 날짜 'YYYY-MM-DD'
let runLogMode = 'day';    // 'day' 날짜별 | 'month' 월 평균
let runReportMonth = '';   // 보고서로 보고 있는 달

/* ---------- 날짜·숫자 도우미 ---------- */
function rlText(elementId, text) {
    const element = document.getElementById(elementId);
    if (element) element.textContent = text;
}

function toMonthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthKey(monthKey, diff) {
    const [year, month] = monthKey.split('-').map(Number);
    return toMonthKey(new Date(year, month - 1 + diff, 1));
}

function monthLabel(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    return `${year}년 ${month}월`;
}

// 초 → '19:40' 또는 '1:05:20'
function formatRunDuration(totalSec) {
    const sec = Math.round(totalSec || 0);
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = String(sec % 60).padStart(2, '0');
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// 1km 에 걸린 평균 시간 → 6'09"
function formatRunPace(totalSec, totalKm) {
    if (!(totalKm >= 0.01)) return '-';
    const paceSec = Math.round(totalSec / totalKm);
    if (paceSec >= 3600) return '-';
    return `${Math.floor(paceSec / 60)}'${String(paceSec % 60).padStart(2, '0')}"`;
}

/* ---------- 기록 모으기 ---------- */
function getRunsOfMonth(monthKey) {
    const logs = (typeof gpsLogs !== 'undefined' && Array.isArray(gpsLogs)) ? gpsLogs : [];
    return logs
        .filter(log => typeof log.recordDate === 'string' && log.recordDate.startsWith(monthKey))
        .sort((a, b) => (a.recordDate + (a.startedAt || '')).localeCompare(b.recordDate + (b.startedAt || '')));
}

function summarizeRuns(runs) {
    const count = runs.length;
    const totalKm = runs.reduce((sum, run) => sum + (Number(run.distance) || 0), 0);
    const totalKcal = runs.reduce((sum, run) => sum + (Number(run.calories) || 0), 0);
    const totalSec = runs.reduce((sum, run) => sum + (Number(run.durationSec) || 0), 0);
    return {
        count,
        totalKm,
        totalKcal,
        totalSec,
        avgKm: count ? totalKm / count : 0,
        avgSec: count ? totalSec / count : 0,
        avgKcal: count ? totalKcal / count : 0,
        pace: formatRunPace(totalSec, totalKm)
    };
}

/* ---------- 코스 그림 (저장된 좌표 → SVG 선) ---------- */
function createRouteSvg(route, height) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const width = 300;
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('class', 'run-route-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '그날 뛴 코스');

    const points = Array.isArray(route) ? route.filter(p => Array.isArray(p) && p.length === 2) : [];
    if (points.length < 2) {
        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', width / 2);
        text.setAttribute('y', height / 2 + 4);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('class', 'run-route-empty');
        text.textContent = '코스 정보가 없는 기록이에요';
        svg.appendChild(text);
        return svg;
    }

    // 위도·경도를 화면 좌표로 바꾼다 (경도는 위도에 따라 간격이 줄어드는 만큼 보정)
    const lats = points.map(p => p[0]);
    const lngs = points.map(p => p[1]);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const kx = Math.cos(midLat * Math.PI / 180);
    const xs = lngs.map(lng => lng * kx);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...lats), maxY = Math.max(...lats);
    const pad = 16;
    const scale = Math.min((width - pad * 2) / Math.max(maxX - minX, 1e-6), (height - pad * 2) / Math.max(maxY - minY, 1e-6));
    const offsetX = (width - (maxX - minX) * scale) / 2;
    const offsetY = (height - (maxY - minY) * scale) / 2;
    const toXY = (i) => [
        offsetX + (xs[i] - minX) * scale,
        height - (offsetY + (lats[i] - minY) * scale)
    ];

    const polyline = document.createElementNS(svgNS, 'polyline');
    polyline.setAttribute('points', points.map((_, i) => toXY(i).map(v => v.toFixed(1)).join(',')).join(' '));
    polyline.setAttribute('class', 'run-route-line');
    svg.appendChild(polyline);

    const addDot = (i, className) => {
        const [x, y] = toXY(i);
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', y.toFixed(1));
        dot.setAttribute('r', '6');
        dot.setAttribute('class', className);
        svg.appendChild(dot);
    };
    addDot(0, 'run-route-start');                 // 출발
    addDot(points.length - 1, 'run-route-end');   // 도착
    return svg;
}

/* ---------- 코스를 카카오 지도 위에 그리기 ----------
   카카오 지도를 쓸 수 있으면(SDK를 불러왔고 인터넷 연결됨) 실제 지도 위에 경로를 그리고,
   아니면 지금처럼 경로 모양만 그린다 (createRouteSvg).
   카드 안 지도는 화면 스크롤을 막지 않게 보기 전용이고, 누르면 끌기·확대가 되는 큰 지도로 열린다. */
function canUseKakaoRouteMap() {
    return typeof kakao !== 'undefined' && kakao.maps && typeof kakao.maps.Map === 'function' && navigator.onLine;
}

function getValidRoutePoints(route) {
    return Array.isArray(route)
        ? route.filter(p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        : [];
}

function createRouteView(route, height, run) {
    const points = getValidRoutePoints(route);
    if (points.length < 2 || !canUseKakaoRouteMap()) return createRouteSvg(route, height);

    const wrap = document.createElement('div');
    wrap.className = 'run-route-map-wrap';
    const box = document.createElement('div');
    box.className = 'run-route-map';
    box.style.height = `${height}px`;
    box.setAttribute('aria-hidden', 'true');

    // 지도 위를 덮는 투명 버튼: 누르면 큰 지도로 연다
    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'run-route-map-hit';
    openButton.setAttribute('aria-label', '코스를 큰 지도로 보기');
    openButton.addEventListener('click', () => openRouteMapModal(points, run));
    const badge = document.createElement('span');
    badge.className = 'run-route-map-badge';
    badge.setAttribute('aria-hidden', 'true');
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-expand';
    badge.append(icon, ' 크게 보기');

    wrap.append(box, openButton, badge);
    // 지도는 화면에 붙어서 크기가 생긴 뒤에 그려야 한다
    drawRouteMapWhenVisible(box, points, height, 0);
    return wrap;
}

// 지도 한 장에 코스(파란 선)와 출발(초록)·도착(파랑) 점을 그린다
function drawRouteOnMap(box, points, interactive) {
    const path = points.map(([lat, lng]) => new kakao.maps.LatLng(lat, lng));
    const map = new kakao.maps.Map(box, {
        center: path[0], level: 4,
        draggable: interactive, scrollwheel: interactive, disableDoubleClickZoom: !interactive, keyboardShortcuts: false
    });
    map.setZoomable(interactive);
    new kakao.maps.Polyline({
        map: map, path: path,
        strokeWeight: interactive ? 6 : 5, strokeColor: '#2563eb', strokeOpacity: 0.9, strokeStyle: 'solid'
    });
    const bounds = new kakao.maps.LatLngBounds();
    path.forEach(point => bounds.extend(point));
    map.setBounds(bounds, 20, 20, 20, 20);
    [[path[0], 'is-start'], [path[path.length - 1], 'is-end']].forEach(([position, kind]) => {
        const dot = document.createElement('span');
        dot.className = `run-map-dot ${kind}`;
        new kakao.maps.CustomOverlay({ map: map, position: position, content: dot, xAnchor: 0.5, yAnchor: 0.5 });
    });
    return map;
}

function drawRouteMapWhenVisible(box, points, height, tries) {
    requestAnimationFrame(() => {
        if (!box.isConnected) {
            if (tries < 30) drawRouteMapWhenVisible(box, points, height, tries + 1);
            return;
        }
        if (box.offsetWidth === 0) {
            if (tries < 30) drawRouteMapWhenVisible(box, points, height, tries + 1);
            return;
        }
        try {
            drawRouteOnMap(box, points, false);
        } catch (error) {
            const wrap = box.parentElement;
            (wrap && wrap.classList.contains('run-route-map-wrap') ? wrap : box).replaceWith(createRouteSvg(points, height));
        }
    });
}

/* ---------- 큰 지도 (화면 전체, 끌기·확대 가능) ---------- */
function openRouteMapModal(points, run) {
    closeRouteMapModal();

    const modal = document.createElement('div');
    modal.id = 'routeMapModal';
    modal.className = 'route-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '코스 지도');

    const head = document.createElement('div');
    head.className = 'route-modal-head';
    const title = document.createElement('p');
    title.className = 'route-modal-title';
    let titleText = '코스 지도';
    if (run && run.recordDate) {
        const timeText = run.startedAt ? new Date(run.startedAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '';
        titleText = `${formatKoreanDate(run.recordDate)}${timeText ? ' · ' + timeText : ''}`;
    }
    title.textContent = titleText;
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'route-modal-close';
    closeButton.setAttribute('aria-label', '큰 지도 닫기');
    const closeIcon = document.createElement('i');
    closeIcon.className = 'fa-solid fa-xmark';
    closeIcon.setAttribute('aria-hidden', 'true');
    closeButton.appendChild(closeIcon);
    closeButton.addEventListener('click', closeRouteMapModal);
    head.append(title, closeButton);

    const mapBox = document.createElement('div');
    mapBox.className = 'route-modal-map';
    modal.append(head, mapBox);

    if (run) {
        const stats = document.createElement('div');
        stats.className = 'run-card-stats route-modal-stats';
        [
            [Number(run.distance || 0).toFixed(2), 'km'],
            [formatRunDuration(run.durationSec), '시간'],
            [formatRunPace(run.durationSec, run.distance), '페이스'],
            [Math.round(run.calories || 0).toLocaleString(), 'kcal']
        ].forEach(([value, label]) => {
            const cell = document.createElement('div');
            const valueEl = document.createElement('strong');
            valueEl.textContent = value;
            const labelEl = document.createElement('span');
            labelEl.textContent = label;
            cell.append(valueEl, labelEl);
            stats.appendChild(cell);
        });
        modal.appendChild(stats);
    }

    document.body.appendChild(modal);
    document.body.classList.add('route-modal-open');
    closeButton.focus();
    requestAnimationFrame(() => {
        try {
            drawRouteOnMap(mapBox, points, true);
        } catch (error) {
            mapBox.replaceWith(createRouteSvg(points, 260));
        }
    });
}

// 큰 지도가 열려 있었으면 닫고 true (뒤로가기 처리: app.js 의 handleAppBack)
function closeRouteMapModal() {
    const modal = document.getElementById('routeMapModal');
    if (!modal) return false;
    modal.remove();
    document.body.classList.remove('route-modal-open');
    return true;
}

// 기록 한 개 카드: 코스 그림 + 거리·시간·페이스·칼로리
function createRunCard(run, titleText) {
    const card = document.createElement('div');
    card.className = 'run-card';

    if (titleText) {
        const title = document.createElement('p');
        title.className = 'run-card-title';
        title.textContent = titleText;
        card.appendChild(title);
    }

    card.appendChild(createRouteView(run.route, 220, run));

    const stats = document.createElement('div');
    stats.className = 'run-card-stats';
    [
        [Number(run.distance || 0).toFixed(2), 'km'],
        [formatRunDuration(run.durationSec), '시간'],
        [formatRunPace(run.durationSec, run.distance), '페이스'],
        [Math.round(run.calories || 0).toLocaleString(), 'kcal']
    ].forEach(([value, label]) => {
        const cell = document.createElement('div');
        const valueEl = document.createElement('strong');
        valueEl.textContent = value;
        const labelEl = document.createElement('span');
        labelEl.textContent = label;
        cell.append(valueEl, labelEl);
        stats.appendChild(cell);
    });
    card.appendChild(stats);
    return card;
}

/* ---------- 월별 기록 화면 ---------- */
function openRunLog(monthKey) {
    runLogMonth = monthKey || toMonthKey(new Date());
    const today = getTodayKey();
    runLogSelectedDay = today.startsWith(runLogMonth) ? today : '';
    switchTab('tab-runlog');
    renderRunLog();
}

function changeRunLogMonth(diff) {
    runLogMonth = shiftMonthKey(runLogMonth, diff);
    const today = getTodayKey();
    runLogSelectedDay = today.startsWith(runLogMonth) ? today : '';
    renderRunLog();
}

function setRunLogMode(mode) {
    runLogMode = mode;
    renderRunLog();
}

function renderRunLog() {
    if (!runLogMonth) runLogMonth = toMonthKey(new Date());
    const runs = getRunsOfMonth(runLogMonth);

    document.getElementById('runLogMonthTitle').textContent = `${monthLabel(runLogMonth)} 런닝`;
    document.getElementById('runLogNextBtn').disabled = runLogMonth >= toMonthKey(new Date());

    document.querySelectorAll('[data-runlog-mode]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.runlogMode === runLogMode));
    });
    document.getElementById('runLogDayView').classList.toggle('hidden', runLogMode !== 'day');
    document.getElementById('runLogMonthView').classList.toggle('hidden', runLogMode !== 'month');

    renderRunLogCalendar(runs);
    renderRunLogDayDetail(runs);
    renderRunLogMonthSummary(runs);

    // 지난달 보고서 버튼: 보고 있는 달의 전달 보고서
    const reportMonth = shiftMonthKey(toMonthKey(new Date()), -1);
    document.getElementById('runReportButtonText').textContent = `${monthLabel(reportMonth)} 보고서 보기`;
}

function renderRunLogCalendar(runs) {
    const grid = document.getElementById('runLogCalendar');
    grid.replaceChildren();

    const ranDays = new Set(runs.map(run => run.recordDate));
    const [year, month] = runLogMonth.split('-').map(Number);
    const firstWeekday = new Date(year, month - 1, 1).getDay();
    const lastDay = new Date(year, month, 0).getDate();
    const today = getTodayKey();

    for (let i = 0; i < firstWeekday; i++) grid.appendChild(document.createElement('span'));

    for (let day = 1; day <= lastDay; day++) {
        const dateKey = `${runLogMonth}-${String(day).padStart(2, '0')}`;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'run-day';
        button.textContent = String(day);
        const weekday = (firstWeekday + day - 1) % 7;
        if (weekday === 0) button.classList.add('is-sun'); // 캘린더 탭과 같이 일요일 빨강, 토요일 파랑
        if (weekday === 6) button.classList.add('is-sat');
        if (ranDays.has(dateKey)) button.classList.add('has-run');
        if (dateKey === today) button.classList.add('is-today');
        if (dateKey > today) button.disabled = true;
        button.setAttribute('aria-pressed', String(dateKey === runLogSelectedDay));
        button.setAttribute('aria-label', `${month}월 ${day}일${ranDays.has(dateKey) ? ', 런닝 기록 있음' : ''}`);
        button.addEventListener('click', () => {
            runLogSelectedDay = dateKey;
            renderRunLog();
        });
        grid.appendChild(button);
    }
}

// 빈 화면에서 런닝 화면으로 바로 보내는 버튼
function goStartRun() {
    switchTab('tab-running');
}

function createEmptyAction(label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'run-empty-action';
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-person-running';
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, ` ${label}`);
    button.addEventListener('click', goStartRun);
    return button;
}

function renderRunLogDayDetail(runs) {
    const box = document.getElementById('runLogDayDetail');
    box.replaceChildren();

    if (!runLogSelectedDay) {
        const hint = document.createElement('p');
        hint.className = 'run-empty';
        hint.textContent = runs.length > 0 ? '파란 날짜를 누르면 그날 기록을 볼 수 있어요.' : '이 달에는 런닝 기록이 없어요.';
        box.appendChild(hint);
        if (runs.length === 0 && runLogMonth === toMonthKey(new Date())) box.appendChild(createEmptyAction('런닝 시작하기'));
        return;
    }

    const dayRuns = runs.filter(run => run.recordDate === runLogSelectedDay);
    const heading = document.createElement('p');
    heading.className = 'run-day-heading';
    heading.textContent = `${formatKoreanDate(runLogSelectedDay)} 기록 ${dayRuns.length}개`;
    box.appendChild(heading);

    if (dayRuns.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'run-empty';
        empty.textContent = runLogSelectedDay === getTodayKey() ? '오늘은 아직 런닝 기록이 없어요.' : '이날은 런닝 기록이 없어요.';
        box.appendChild(empty);
        if (runLogSelectedDay === getTodayKey()) box.appendChild(createEmptyAction('지금 런닝 시작하기'));
        return;
    }

    dayRuns.forEach((run, index) => {
        const timeText = run.startedAt ? new Date(run.startedAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '';
        const title = dayRuns.length > 1 || timeText ? `${index + 1}번째 런닝${timeText ? ' · ' + timeText : ''}` : '';
        box.appendChild(createRunCard(run, title));
    });
}

function renderRunLogMonthSummary(runs) {
    const s = summarizeRuns(runs);
    rlText('rlCount', `${s.count}회`);
    rlText('rlTotalKm', `${s.totalKm.toFixed(1)}km`);
    rlText('rlTotalKcal', `${Math.round(s.totalKcal).toLocaleString()}kcal`);
    rlText('rlTotalTime', formatRunDuration(s.totalSec));
    rlText('rlAvgKm', s.count ? `${s.avgKm.toFixed(2)}km` : '-');
    rlText('rlAvgTime', s.count ? formatRunDuration(s.avgSec) : '-');
    rlText('rlAvgPace', s.pace);
    rlText('rlAvgKcal', s.count ? `${Math.round(s.avgKcal).toLocaleString()}kcal` : '-');
    document.getElementById('rlEmpty').classList.toggle('hidden', s.count > 0);
}

/* ---------- 지난달 보고서 ---------- */
function openRunReport(monthKey) {
    runReportMonth = monthKey || shiftMonthKey(toMonthKey(new Date()), -1);
    switchTab('tab-runreport');
    renderRunReport();
}

// 전달과 비교: ▲ +3.2km / ▼ -1회 / 같음
function setDiffText(elementId, current, previous, formatter) {
    const element = document.getElementById(elementId);
    const diff = current - previous;
    element.classList.remove('is-up', 'is-down');
    if (Math.abs(diff) < 1e-9) {
        element.textContent = '지난달과 같음';
        return;
    }
    element.classList.add(diff > 0 ? 'is-up' : 'is-down');
    element.textContent = `${diff > 0 ? '▲ +' : '▼ -'}${formatter(Math.abs(diff))}`;
}

function renderRunReport() {
    const runs = getRunsOfMonth(runReportMonth);
    const prevRuns = getRunsOfMonth(shiftMonthKey(runReportMonth, -1));
    const s = summarizeRuns(runs);
    const p = summarizeRuns(prevRuns);
    const [, month] = runReportMonth.split('-').map(Number);

    rlText('rrTitle', `${monthLabel(runReportMonth)} 런닝 보고서`);
    rlText('rrLead', s.count > 0
        ? `${month}월에 ${s.count}번, 모두 ${s.totalKm.toFixed(1)}km를 달렸어요.`
        : `${month}월에는 런닝 기록이 없어요. 이번 달엔 한 번 달려 볼까요?`);
    document.getElementById('rrEmptyAction').classList.toggle('hidden', s.count > 0);

    rlText('rrCount', `${s.count}회`);
    rlText('rrTotalKm', `${s.totalKm.toFixed(1)}km`);
    rlText('rrTotalKcal', `${Math.round(s.totalKcal).toLocaleString()}kcal`);
    rlText('rrTotalTime', formatRunDuration(s.totalSec));
    setDiffText('rrCountDiff', s.count, p.count, v => `${v}회`);
    setDiffText('rrKmDiff', s.totalKm, p.totalKm, v => `${v.toFixed(1)}km`);
    setDiffText('rrKcalDiff', s.totalKcal, p.totalKcal, v => `${Math.round(v).toLocaleString()}kcal`);
    setDiffText('rrTimeDiff', s.totalSec, p.totalSec, v => formatRunDuration(v));

    rlText('rrAvgKm', s.count ? `${s.avgKm.toFixed(2)}km` : '-');
    rlText('rrAvgTime', s.count ? formatRunDuration(s.avgSec) : '-');
    rlText('rrAvgPace', s.pace);
    rlText('rrAvgKcal', s.count ? `${Math.round(s.avgKcal).toLocaleString()}kcal` : '-');

    // 가장 길게 뛴 날
    const bestBox = document.getElementById('rrBest');
    bestBox.replaceChildren();
    document.getElementById('rrBestCard').classList.toggle('hidden', s.count === 0);
    if (s.count > 0) {
        const best = runs.reduce((a, b) => ((Number(b.distance) || 0) > (Number(a.distance) || 0) ? b : a));
        bestBox.appendChild(createRunCard(best, formatKoreanDate(best.recordDate)));
    }
}

/* ---------- 알림에서 보고서 열기 / 알림 문장 넘기기 ---------- */

// 매월 1일 알림을 누르면 MainActivity 가 부른다. 로그인 정보가 준비될 때까지 잠깐 기다렸다가
// 지난달 '월간 운동 보고서'(monthly-report.js)를 연다. 런닝 보고서는 그 안의 버튼으로 이동한다
function openRunReportFromNotification(tries = 0) {
    if (typeof currentUser !== 'undefined' && currentUser !== null && typeof openWorkReport === 'function') {
        openWorkReport();
        return;
    }
    if (tries < 40) setTimeout(() => openRunReportFromNotification(tries + 1), 250);
}

// 이번 달 기록 요약 문장을 안드로이드에 넘겨 둔다 → 다음 달 1일 알림에 그대로 쓰인다
// (전체 운동 요약 문장은 monthly-report.js 의 buildMonthlySummaryText)
function syncMonthlyRunSummary() {
    if (!window.RoutineNoteApp || !RoutineNoteApp.setMonthlyRunSummary) return;
    if (typeof currentUser === 'undefined' || currentUser === null) return;
    const monthKey = toMonthKey(new Date());
    const [, month] = monthKey.split('-').map(Number);
    let text;
    if (typeof buildMonthlySummaryText === 'function') {
        text = buildMonthlySummaryText(monthKey);
    } else {
        const s = summarizeRuns(getRunsOfMonth(monthKey));
        text = s.count > 0
            ? `${month}월에 ${s.count}번, ${s.totalKm.toFixed(1)}km를 달렸어요. 눌러서 보고서를 확인해 보세요.`
            : `${month}월에는 런닝 기록이 없어요. 이번 달엔 한 번 달려 볼까요?`;
    }
    RoutineNoteApp.setMonthlyRunSummary(monthKey, text);
}

// 앱을 다른 화면으로 내릴 때마다 최신 요약으로 다시 넘겨 둔다 (루틴 완료 등 런닝 외 기록도 반영)
document.addEventListener('visibilitychange', () => {
    if (document.hidden) syncMonthlyRunSummary();
});

// 앱을 열고 로그인 정보가 준비되면 한 번 넘겨 둔다
window.addEventListener('load', () => {
    let tries = 0;
    const timer = setInterval(() => {
        tries++;
        if (typeof currentUser !== 'undefined' && currentUser !== null) {
            syncMonthlyRunSummary();
            clearInterval(timer);
        } else if (tries > 40) {
            clearInterval(timer);
        }
    }, 500);
});
