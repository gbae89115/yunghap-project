/* 시연용 계정(testuser) 지난달 예시 기록
   담당: 장정민 (UI/UX)
   - 발표 시연에서 지난달 보고서(런닝 보고서 · 월간 운동 보고서)와 월별 런닝 기록이
     빈 화면으로 보이지 않게, 시연용 계정에만 지난달 기록을 한 번 채워 둔다.
     다른 사용자에게는 아무 영향이 없다 (isDemoUser).
   - 지난달 런닝 기록이 하나라도 있으면(직접 기록했거나 이미 채웠으면) 아무것도 하지 않는다.
   - 이미 기록이 있는 날은 건드리지 않고, 비어 있는 날만 채운다.
   - 채운 기록은 실제 기록과 똑같이 저장되므로 지우기 · 고치기도 똑같이 된다.
   쓰는 값: app.js (isDemoUser, currentUser, workoutState, gpsLogs, exerciseLogs, bodyRecords,
   bodyProfile, nextRoutineId, nextExerciseLogId, defaultRoutineNames, computeBodyMetrics,
   saveStoredValue, persistWorkoutState, refreshAllViews), run-log.js (toMonthKey, shiftMonthKey),
   kakao-map.js (getDistanceKm, calculateRunCalories) */

// 런닝 코스: 부평열우물숲(인천 부평구 십정동) 안쪽 둘레길, 한 바퀴 약 0.96km
// 카카오맵에서 공원 모양을 따라 찍은 좌표 (북쪽 끝에서 시계 방향)
const DEMO_PARK_LOOP = [
    [37.47686, 126.69341], [37.47679, 126.69383], [37.47641, 126.6939], [37.47587, 126.69374],
    [37.47529, 126.69358], [37.47472, 126.69338], [37.47414, 126.69316], [37.47368, 126.69293],
    [37.47322, 126.6927], [37.4729, 126.69247], [37.47293, 126.69226], [37.47322, 126.69226],
    [37.47368, 126.69232], [37.47414, 126.69241], [37.47472, 126.69255], [37.47529, 126.69274],
    [37.47587, 126.69293], [37.47635, 126.6931], [37.47665, 126.69326]
];

// 두 가지로 돈다: 서쪽 입구에서 시계 방향 / 남쪽 끝에서 반시계 방향
const DEMO_COURSES = [
    { start: 16, clockwise: true },
    { start: 9, clockwise: false }
];

// 지난달 런닝: [날짜, 코스, 목표 거리(km), 페이스(초/km), 출발 시각]
// 달이 지날수록 거리는 늘고 페이스는 빨라지는 흐름
const DEMO_RUNS = [
    [2, 0, 3.2, 372, '07:10'], [4, 1, 2.5, 378, '19:30'], [7, 0, 4.1, 360, '07:05'],
    [9, 1, 3.0, 365, '20:10'], [12, 0, 5.0, 352, '08:00'], [15, 0, 3.6, 358, '18:40'],
    [18, 1, 4.3, 346, '07:15'], [21, 0, 6.1, 349, '09:00'], [24, 1, 3.4, 341, '19:20'],
    [27, 0, 4.8, 338, '07:00'], [29, 1, 5.2, 335, '08:30']
];

// 런닝 외 운동한 날
const DEMO_WEIGHT_DAYS = [3, 6, 10, 13, 17, 20, 23, 26, 28];
const DEMO_REST_DAYS = [5, 11, 19, 25];
const DEMO_PARTIAL_DAYS = [14]; // 웨이트는 했지만 스트레칭은 못 한 날
const DEMO_MISSED_DAYS = [16];  // 계획만 하고 못 한 날

// 웨이트 날 운동일지 (번갈아 가며, 무게는 조금씩 늘어난다)
const DEMO_WORKOUT_SETS = [
    [['스쿼트', 5, 60, 8], ['레그 프레스', 4, 100, 10], ['런지', 3, 10, 12]],
    [['벤치프레스', 5, 45, 8], ['랫풀다운', 4, 40, 10], ['덤벨 숄더프레스', 3, 12, 12]],
    [['데드리프트', 4, 70, 6], ['바벨 로우', 4, 40, 10], ['덤벨 컬', 3, 10, 12]]
];

// 예시 코스를 바꾸면 숫자를 올린다: 예전 버전으로 채운 예시 런닝은 새 코스로 바꿔 넣는다
const DEMO_VERSION = 2;

function demoDateKey(monthKey, day) {
    return `${monthKey}-${String(day).padStart(2, '0')}`;
}

// 둘레길을 따라 목표 거리만큼 도는 경로 (약 20m마다 한 점, 좌표는 저장 방식과 같게 소수 5자리)
function buildDemoRoute(course, targetKm, seed) {
    const loop = course.clockwise ? DEMO_PARK_LOOP : [...DEMO_PARK_LOOP].reverse();
    const count = loop.length;
    const start = course.clockwise ? course.start : count - 1 - course.start;
    const route = [];
    // 사람이 뛴 것처럼 몇 m 정도 살짝 흔들리게
    const addPoint = (lat, lng, index) => {
        const wobble = 0.00002 * Math.sin(index * 1.3 + seed * 2);
        route.push([Number((lat + wobble).toFixed(5)), Number((lng + wobble * 0.8).toFixed(5))]);
    };

    addPoint(loop[start][0], loop[start][1], 0);
    let km = 0;
    let pointIndex = 1;
    for (let i = 0; km < targetKm; i++) {
        const from = loop[(start + i) % count];
        const to = loop[(start + i + 1) % count];
        const segmentKm = getDistanceKm(from[0], from[1], to[0], to[1]);
        const steps = Math.max(1, Math.round(segmentKm / 0.02));
        for (let step = 1; step <= steps && km < targetKm; step++) {
            const t = step / steps;
            addPoint(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, pointIndex++);
            km += segmentKm / steps;
        }
    }
    return route;
}

function measureRouteKm(route) {
    let km = 0;
    for (let i = 1; i < route.length; i++) {
        km += getDistanceKm(route[i - 1][0], route[i - 1][1], route[i][0], route[i][1]);
    }
    return km;
}

function addDemoRuns(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    let nextGpsId = gpsLogs.reduce((maxId, log) => Math.max(maxId, log.gpsId || 0), 0) + 1;

    DEMO_RUNS.forEach(([day, courseIndex, targetKm, paceSec, time], index) => {
        const route = buildDemoRoute(DEMO_COURSES[courseIndex], targetKm, index * 0.7);
        const distance = Number(measureRouteKm(route).toFixed(2));
        const [hour, minute] = time.split(':').map(Number);
        gpsLogs.push({
            gpsId: nextGpsId++,
            recordDate: demoDateKey(monthKey, day),
            distance: distance,
            calories: Math.round(calculateRunCalories(distance)),
            durationSec: Math.round(distance * paceSec),
            route: route,
            startedAt: new Date(year, month - 1, day, hour, minute).toISOString(),
            demoVersion: DEMO_VERSION
        });
    });
}

function createDemoRoutine(routineType, completed) {
    return { id: nextRoutineId++, name: defaultRoutineNames[routineType], completed: completed, routineType: routineType };
}

function addDemoWorkoutDays(monthKey) {
    const isEmptyDay = (dateKey) => !workoutState[dateKey] || workoutState[dateKey].length === 0;

    // 런닝한 날은 루틴의 런닝 항목도 완료로 맞춘다
    DEMO_RUNS.forEach(([day]) => {
        const dateKey = demoDateKey(monthKey, day);
        if (isEmptyDay(dateKey)) {
            workoutState[dateKey] = [createDemoRoutine('RUNNING', true)];
            return;
        }
        const runningItems = workoutState[dateKey].filter(item => item.routineType === 'RUNNING');
        if (runningItems.length === 0) workoutState[dateKey].push(createDemoRoutine('RUNNING', true));
        else runningItems.forEach(item => { item.completed = true; });
    });

    const fill = (days, makeRoutines) => days.forEach(day => {
        const dateKey = demoDateKey(monthKey, day);
        if (isEmptyDay(dateKey)) workoutState[dateKey] = makeRoutines();
    });
    fill(DEMO_WEIGHT_DAYS, () => [createDemoRoutine('WEIGHT', true)]);
    fill(DEMO_REST_DAYS, () => [createDemoRoutine('REST', true)]);
    fill(DEMO_PARTIAL_DAYS, () => [createDemoRoutine('WEIGHT', true), createDemoRoutine('REST', false)]);
    fill(DEMO_MISSED_DAYS, () => [createDemoRoutine('WEIGHT', false)]);
}

function addDemoExerciseLogs(monthKey) {
    DEMO_WEIGHT_DAYS.forEach((day, index) => {
        const dateKey = demoDateKey(monthKey, day);
        if ((exerciseLogs[dateKey] || []).length > 0) return;
        const extraKg = Math.floor(index / DEMO_WORKOUT_SETS.length) * 2.5;
        exerciseLogs[dateKey] = DEMO_WORKOUT_SETS[index % DEMO_WORKOUT_SETS.length].map(([name, sets, kg, reps]) => ({
            id: nextExerciseLogId++,
            exerciseName: name,
            setCount: sets,
            weight: kg > 20 ? kg + extraKg : kg,
            reps: reps,
            alarmTime: '',
            repeatDays: []
        }));
    });
}

// 그달 체중 기록이 2개보다 적으면 월초 · 월말 기록을 더해 체중 변화가 보이게 한다
function addDemoBodyRecords(monthKey) {
    const inMonth = bodyRecords.filter(record => record.recordDate.startsWith(monthKey));
    if (inMonth.length >= 2 || !bodyProfile) return;

    let nextId = bodyRecords.reduce((maxId, record) => Math.max(maxId, record.bodyRecordId || 0), 0) + 1;
    [[3, 1.4], [28, 0.5]].forEach(([day, offset]) => {
        const recordDate = demoDateKey(monthKey, day);
        if (bodyRecords.some(record => record.recordDate === recordDate)) return;
        const weight = Math.round((bodyProfile.weight + offset) * 10) / 10;
        const metrics = computeBodyMetrics({ ...bodyProfile, weight: weight });
        bodyRecords.push({
            bodyRecordId: nextId++,
            userId: currentUser.userId,
            recordDate: recordDate,
            height: bodyProfile.height,
            weight: weight,
            bmi: Number(metrics.bmi.toFixed(2)),
            bmr: Math.round(metrics.bmr)
        });
    });
}

// 예전 버전으로 채운 예시 런닝인지 (날짜와 출발 시각이 예시 목록과 같고 버전이 다름)
function isOldDemoRun(run, monthKey) {
    if (!(run.recordDate || '').startsWith(monthKey) || run.demoVersion === DEMO_VERSION || !run.startedAt) return false;
    const started = new Date(run.startedAt);
    return DEMO_RUNS.some(([day, , , , time]) => {
        const [hour, minute] = time.split(':').map(Number);
        return run.recordDate === demoDateKey(monthKey, day) && started.getHours() === hour && started.getMinutes() === minute;
    });
}

// beginSession(app.js)에서 기록을 다 불러온 뒤 부른다
async function fillDemoLastMonth() {
    if (typeof isDemoUser !== 'function' || !isDemoUser() || !isWorkoutLoaded) return;
    if (typeof toMonthKey !== 'function' || typeof getDistanceKm !== 'function') return;

    const monthKey = shiftMonthKey(toMonthKey(new Date()), -1);

    // 예전 코스로 채운 예시 런닝이 있으면 새 코스로만 바꾼다 (운동·운동일지·체중은 그대로)
    const oldDemoRuns = gpsLogs.filter(log => isOldDemoRun(log, monthKey));
    if (oldDemoRuns.length > 0) {
        for (let i = gpsLogs.length - 1; i >= 0; i--) {
            if (oldDemoRuns.includes(gpsLogs[i])) gpsLogs.splice(i, 1);
        }
        addDemoRuns(monthKey);
        await saveStoredValue('gpsLogs', gpsLogs);
        refreshAllViews();
        return;
    }

    if (gpsLogs.some(log => (log.recordDate || '').startsWith(monthKey))) return; // 이미 지난달 런닝 기록이 있음

    addDemoRuns(monthKey);
    addDemoWorkoutDays(monthKey);
    addDemoExerciseLogs(monthKey);
    addDemoBodyRecords(monthKey);

    isWorkoutCustom = true;
    await saveStoredValue('gpsLogs', gpsLogs);
    await saveStoredValue('exerciseLogs', exerciseLogs);
    await saveStoredValue('bodyRecords', bodyRecords);
    await persistWorkoutState();
    refreshAllViews();
}
