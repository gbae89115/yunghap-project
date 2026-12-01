/* 월간 운동 보고서 (런닝 보고서와 별도로, 그달의 모든 운동 기록을 모아 본다)
   담당: 장정민 (UI/UX)
   - 운동한 날 · 루틴 완수율 · 최장 연속 달성 (workoutState)
   - 종류별 횟수(런닝 · 웨이트 · 휴식 · 직접 입력) + 예상 소모 칼로리
   - 운동일지 요약: 기록한 운동 수, 총 세트, 많이 한 운동 3가지 (exerciseLogs)
   - 체중 변화: 그달 첫 기록 → 마지막 기록 (bodyRecords)
   - 런닝 한 줄 요약 + 런닝 보고서로 이동 (run-log.js)
   매월 1일 오전 8시 알림을 누르면 지난달 이 보고서가 열린다.
   날짜·런닝 계산 도우미(toMonthKey, shiftMonthKey, monthLabel, getRunsOfMonth, summarizeRuns,
   rlText, setDiffText)는 run-log.js 에 있다. */

let workReportMonth = '';

const ROUTINE_TYPE_INFO = [
    { type: 'RUNNING', label: '런닝', icon: 'fa-person-running', color: 'bg-brand-500' },
    { type: 'WEIGHT', label: '웨이트', icon: 'fa-dumbbell', color: 'bg-purple-500' },
    { type: 'REST', label: '휴식 · 스트레칭', icon: 'fa-spa', color: 'bg-emerald-500' },
    { type: 'CUSTOM', label: '직접 입력', icon: 'fa-pen', color: 'bg-amber-500' }
];

function daysInMonthKey(monthKey) {
    const [year, month] = monthKey.split('-').map(Number);
    return new Date(year, month, 0).getDate();
}

/* ---------- 그달 기록 모으기 ---------- */
function summarizeWorkoutMonth(monthKey) {
    const state = (typeof workoutState !== 'undefined' && workoutState) ? workoutState : {};
    const logs = (typeof exerciseLogs !== 'undefined' && exerciseLogs) ? exerciseLogs : {};
    const records = (typeof bodyRecords !== 'undefined' && Array.isArray(bodyRecords)) ? bodyRecords : [];

    const dates = Object.keys(state).filter(date => date.startsWith(monthKey)).sort();
    let activeDays = 0;      // 하나라도 완료한 날
    let recordedDays = 0;    // 루틴을 정해 둔 날
    let completedDays = 0;   // 전부 완료한 날
    const typeCounts = { RUNNING: 0, WEIGHT: 0, REST: 0, CUSTOM: 0 };
    const runningDaysWithoutGps = new Set();

    dates.forEach(date => {
        const routines = state[date] || [];
        if (routines.length === 0) return;
        recordedDays++;
        const status = getDayStatus(routines);
        if (status === 'completed') completedDays++;
        if (status === 'completed' || status === 'partial') activeDays++;
        routines.forEach(item => {
            if (!item.completed) return;
            const type = typeCounts[item.routineType] !== undefined ? item.routineType : 'CUSTOM';
            typeCounts[type]++;
            if (type === 'RUNNING') runningDaysWithoutGps.add(date);
        });
    });

    // 최장 연속 달성: 그달 안에서 '전부 완료한 날'이 이어진 가장 긴 날 수
    let longestStreak = 0;
    let streak = 0;
    for (let day = 1; day <= daysInMonthKey(monthKey); day++) {
        const date = `${monthKey}-${String(day).padStart(2, '0')}`;
        if (getDayStatus(state[date]) === 'completed') {
            streak++;
            longestStreak = Math.max(longestStreak, streak);
        } else {
            streak = 0;
        }
    }

    // 예상 소모 칼로리: 런닝은 실제 기록(몸무게 기준), 나머지는 종류별 추정치
    const runs = getRunsOfMonth(monthKey);
    runs.forEach(run => runningDaysWithoutGps.delete(run.recordDate));
    const runKcal = runs.reduce((sum, run) => sum + (Number(run.calories) || 0), 0);
    const kcalTable = (typeof estimatedKcalByType !== 'undefined') ? estimatedKcalByType : { RUNNING: 400, WEIGHT: 250, REST: 40, CUSTOM: 150 };
    const otherKcal = typeCounts.WEIGHT * kcalTable.WEIGHT + typeCounts.REST * kcalTable.REST + typeCounts.CUSTOM * kcalTable.CUSTOM;
    const totalKcal = runKcal + otherKcal + runningDaysWithoutGps.size * kcalTable.RUNNING;

    // 운동일지
    const exerciseMap = {};
    let exerciseCount = 0;
    let totalSets = 0;
    Object.keys(logs).filter(date => date.startsWith(monthKey)).forEach(date => {
        (logs[date] || []).forEach(entry => {
            const name = String(entry.exerciseName || entry.name || '').trim();
            if (!name) return;
            exerciseCount++;
            totalSets += Number(entry.setCount) || 0;
            if (!exerciseMap[name]) exerciseMap[name] = { name, count: 0, maxWeight: 0 };
            exerciseMap[name].count++;
            exerciseMap[name].maxWeight = Math.max(exerciseMap[name].maxWeight, Number(entry.weight) || 0);
        });
    });
    const topExercises = Object.values(exerciseMap)
        .sort((a, b) => b.count - a.count || b.maxWeight - a.maxWeight)
        .slice(0, 3);

    // 체중 변화
    const monthRecords = records.filter(r => typeof r.recordDate === 'string' && r.recordDate.startsWith(monthKey))
        .sort((a, b) => a.recordDate.localeCompare(b.recordDate));

    return {
        activeDays,
        completionRate: recordedDays ? Math.round(completedDays / recordedDays * 100) : 0,
        recordedDays,
        longestStreak,
        typeCounts,
        totalKcal,
        exerciseCount,
        totalSets,
        topExercises,
        firstBody: monthRecords[0] || null,
        lastBody: monthRecords.length > 1 ? monthRecords[monthRecords.length - 1] : null,
        run: summarizeRuns(runs)
    };
}

/* ---------- 화면 ---------- */
function openWorkReport(monthKey) {
    workReportMonth = monthKey || shiftMonthKey(toMonthKey(new Date()), -1);
    switchTab('tab-workreport');
    renderWorkReport();
}

function changeWorkReportMonth(diff) {
    workReportMonth = shiftMonthKey(workReportMonth, diff);
    renderWorkReport();
}

function renderWorkReport() {
    const s = summarizeWorkoutMonth(workReportMonth);
    const p = summarizeWorkoutMonth(shiftMonthKey(workReportMonth, -1));
    const [, month] = workReportMonth.split('-').map(Number);
    const isLastMonth = workReportMonth === shiftMonthKey(toMonthKey(new Date()), -1);

    rlText('wrKicker', isLastMonth ? '지난달 기록이에요!' : '월간 운동 보고서');
    rlText('wrTitle', `${monthLabel(workReportMonth)} 운동 보고서`);
    rlText('wrLead', s.activeDays > 0
        ? `${month}월에 ${s.activeDays}일 운동했어요.${s.longestStreak >= 2 ? ` 가장 길게 ${s.longestStreak}일 연속으로 해냈어요.` : ''}`
        : `${month}월에는 운동 기록이 없어요.`);
    document.getElementById('wrEmptyAction').classList.toggle('hidden', s.activeDays > 0);
    document.getElementById('wrNextBtn').disabled = workReportMonth >= toMonthKey(new Date());

    // 운동한 날
    rlText('wrActiveDays', `${s.activeDays}일`);
    rlText('wrCompletion', s.recordedDays ? `${s.completionRate}%` : '-');
    rlText('wrStreak', `${s.longestStreak}일`);
    setDiffText('wrActiveDiff', s.activeDays, p.activeDays, v => `${v}일`);

    // 종류별 횟수
    const list = document.getElementById('wrTypeList');
    list.replaceChildren();
    const maxCount = Math.max(1, ...Object.values(s.typeCounts));
    ROUTINE_TYPE_INFO.forEach(info => {
        const count = s.typeCounts[info.type];
        const row = document.createElement('div');
        row.className = 'wr-type-row';

        const label = document.createElement('span');
        label.className = 'wr-type-label';
        const icon = document.createElement('i');
        icon.className = `fa-solid ${info.icon}`;
        icon.setAttribute('aria-hidden', 'true');
        label.append(icon, ` ${info.label}`);

        const track = document.createElement('div');
        track.className = 'wr-type-track';
        const bar = document.createElement('div');
        bar.className = `wr-type-bar ${info.color}`;
        bar.style.width = `${Math.round(count / maxCount * 100)}%`;
        track.appendChild(bar);

        const value = document.createElement('strong');
        value.className = 'wr-type-count';
        value.textContent = `${count}회`;

        row.append(label, track, value);
        list.appendChild(row);
    });
    rlText('wrKcal', `${Math.round(s.totalKcal).toLocaleString()}kcal`);
    setDiffText('wrKcalDiff', s.totalKcal, p.totalKcal, v => `${Math.round(v).toLocaleString()}kcal`);

    // 운동일지
    rlText('wrExerciseCount', `${s.exerciseCount}개`);
    rlText('wrTotalSets', `${s.totalSets}세트`);
    const top = document.getElementById('wrTopExercises');
    top.replaceChildren();
    if (s.topExercises.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'run-empty';
        empty.textContent = '이 달에는 운동일지 기록이 없어요.';
        top.appendChild(empty);
    } else {
        s.topExercises.forEach((exercise, index) => {
            const row = document.createElement('div');
            row.className = 'wr-top-row';
            const rank = document.createElement('span');
            rank.className = 'wr-top-rank';
            rank.textContent = String(index + 1);
            const name = document.createElement('span');
            name.className = 'wr-top-name';
            name.textContent = exercise.name;
            const meta = document.createElement('span');
            meta.className = 'wr-top-meta';
            meta.textContent = `${exercise.count}회${exercise.maxWeight > 0 ? ` · 최고 ${exercise.maxWeight}kg` : ''}`;
            row.append(rank, name, meta);
            top.appendChild(row);
        });
    }

    // 체중 변화
    const bodyBox = document.getElementById('wrBody');
    bodyBox.replaceChildren();
    if (s.firstBody && s.lastBody) {
        const diff = Number(s.lastBody.weight) - Number(s.firstBody.weight);
        const text = document.createElement('p');
        text.className = 'wr-body-main';
        text.textContent = `${Number(s.firstBody.weight).toFixed(1)}kg → ${Number(s.lastBody.weight).toFixed(1)}kg`;
        const change = document.createElement('p');
        change.className = `wr-body-diff ${diff < 0 ? 'is-down' : diff > 0 ? 'is-up' : ''}`;
        change.textContent = Math.abs(diff) < 0.05 ? '변화 없음' : `${diff < 0 ? '▼' : '▲'} ${Math.abs(diff).toFixed(1)}kg`;
        const bmi = document.createElement('p');
        bmi.className = 'wr-body-sub';
        bmi.textContent = (s.firstBody.bmi && s.lastBody.bmi)
            ? `BMI ${Number(s.firstBody.bmi).toFixed(1)} → ${Number(s.lastBody.bmi).toFixed(1)} · ${formatKoreanDate(s.firstBody.recordDate)} ~ ${formatKoreanDate(s.lastBody.recordDate)}`
            : `${formatKoreanDate(s.firstBody.recordDate)} ~ ${formatKoreanDate(s.lastBody.recordDate)}`;
        bodyBox.append(text, change, bmi);
    } else {
        const empty = document.createElement('p');
        empty.className = 'run-empty';
        empty.textContent = s.firstBody ? '체중 기록이 1개라 변화를 비교할 수 없어요.' : '이 달에는 체중 기록이 없어요.';
        bodyBox.appendChild(empty);
    }

    // 런닝 한 줄 요약
    rlText('wrRunLine', s.run.count > 0
        ? `${s.run.count}번 · ${s.run.totalKm.toFixed(1)}km · 평균 페이스 ${s.run.pace}`
        : '이 달에는 런닝 기록이 없어요.');
}

/* ---------- 매월 1일 알림 ---------- */

// 알림에 넣을 이번 달 요약 문장 (런닝 + 전체 운동)
function buildMonthlySummaryText(monthKey) {
    const [, month] = monthKey.split('-').map(Number);
    const s = summarizeWorkoutMonth(monthKey);
    if (s.activeDays === 0 && s.run.count === 0) {
        return `${month}월에는 운동 기록이 없어요. 이번 달엔 가볍게 시작해 볼까요?`;
    }
    const parts = [];
    if (s.run.count > 0) parts.push(`런닝 ${s.run.count}번(${s.run.totalKm.toFixed(1)}km)`);
    if (s.typeCounts.WEIGHT > 0) parts.push(`웨이트 ${s.typeCounts.WEIGHT}번`);
    const detail = parts.length ? ` ${parts.join(', ')}을 했어요.` : '';
    // 루틴 체크 없이 런닝만 저장한 날도 운동한 날로 센다
    const runDays = new Set(getRunsOfMonth(monthKey).map(run => run.recordDate)).size;
    const days = Math.max(s.activeDays, runDays);
    return `${month}월에 ${days}일 운동했어요.${detail} 눌러서 보고서를 확인해 보세요.`;
}
