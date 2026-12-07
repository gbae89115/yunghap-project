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

// 런닝 코스 (부천 중앙공원 · 상동호수공원 둘레를 도는 타원 코스)
const DEMO_COURSES = [
    { lat: 37.5036, lng: 126.7641, rLat: 0.0042, rLng: 0.0056 }, // 한 바퀴 약 3km
    { lat: 37.5001, lng: 126.7506, rLat: 0.0030, rLng: 0.0040 }  // 한 바퀴 약 2.2km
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

function demoDateKey(monthKey, day) {
    return `${monthKey}-${String(day).padStart(2, '0')}`;
}

// 코스를 따라 목표 거리만큼 도는 경로 (좌표는 저장 방식과 같게 소수 5자리)
function buildDemoRoute(course, targetKm, seed) {
    const lapKm = 2 * Math.PI * Math.sqrt(((course.rLat * 111.0) ** 2 + (course.rLng * 88.4) ** 2) / 2);
    const turns = targetKm / lapKm;
    const pointCount = Math.max(40, Math.round(targetKm * 25));
    const route = [];
    for (let i = 0; i <= pointCount; i++) {
        const angle = (i / pointCount) * turns * 2 * Math.PI + seed;
        const wobble = 0.00008 * Math.sin(i * 1.7 + seed * 3); // 사람이 뛴 것처럼 살짝 흔들리게
        const lat = course.lat + (course.rLat + wobble) * Math.sin(angle);
        const lng = course.lng + (course.rLng + wobble) * Math.cos(angle);
        route.push([Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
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
            startedAt: new Date(year, month - 1, day, hour, minute).toISOString()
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

// beginSession(app.js)에서 기록을 다 불러온 뒤 부른다
async function fillDemoLastMonth() {
    if (typeof isDemoUser !== 'function' || !isDemoUser() || !isWorkoutLoaded) return;
    if (typeof toMonthKey !== 'function' || typeof getDistanceKm !== 'function') return;

    const monthKey = shiftMonthKey(toMonthKey(new Date()), -1);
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
