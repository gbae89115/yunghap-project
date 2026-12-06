/* 서버(DB) API 호출
   담당: 최진범 (카카오 API·DB)
   (index.html에서 분리 — 내용은 그대로) */

const API_BASE_URL = 'https://routinenote-backend.onrender.com/api';

// 1. 페이지 로드 시 백엔드에서 오늘 루틴 목록 조회
async function loadTodayRoutines() {
    try {
    const response = await fetch(`${API_BASE_URL}/workout/today?userId=testuser`);
    const data = await response.json();
    if (data.success) {
        console.log('DB에서 조회된 루틴 데이터:', data);
    }
    } catch (error) {
    console.error('오늘 루틴 불러오기 실패:', error);
    }
}

// 2. 운동 루틴 체크박스 클릭 시 DB 상태 업데이트
async function updateRoutineCheck(selectionId, isChecked) {
    try {
    const response = await fetch(`${API_BASE_URL}/workout/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectionId, isChecked })
    });
    const data = await response.json();
    if (data.success) {
        console.log('DB 업데이트 성공!');
    }
    } catch (error) {
    console.error('상태 변경 저장 실패:', error);
    }
}

// 3. GPS 런닝 종료 시 기록 저장 (성공하면 true, 실패하면 false)
async function saveGpsRecord(selectionId, distance, calories, routePath) {
    try {
        const response = await fetch(`${API_BASE_URL}/workout/gps`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ selectionId, distance, calories, routePath, userId: currentUser ? currentUser.userId : null })
        });
        const data = await response.json();
        if (data.success) console.log('GPS 기록 서버 저장 완료, gpsId =', data.gpsId);
        return data.success === true;
    } catch (error) {
        console.error('GPS 저장 실패:', error);
        return false;
    }
}

// ==========================================
// 카카오 로그인
// ==========================================

// 카카오 로그인 버튼을 누르면 실행
function startKakaoLogin() {
    window.location.href = `${API_BASE_URL}/auth/kakao/login`;
}

// 카카오 로그인 후 앱으로 돌아왔을 때 처리 (처리했으면 true)
async function handleKakaoLoginReturn() {
    const hash = window.location.hash;
    if (!hash.startsWith('#kakao')) return false;

    // 주소창에서 로그인 정보 지우기
    history.replaceState(null, '', window.location.pathname);

    const params = new URLSearchParams(hash.slice(1));
    if (params.has('kakaoError')) {
        showToast('카카오 로그인에 실패했어요. 다시 시도해 주세요.');
        return false;
    }

    try {
        const data = JSON.parse(params.get('kakaoLogin'));
        if (!data || !data.userId) return false;

        // 기기 계정 목록에 없으면 추가 (앱을 다시 켜도 로그인 유지)
        let account = findAccount(data.userId);
        if (!account) {
            account = { userId: data.userId, provider: 'KAKAO', createdAt: new Date().toISOString() };
            const accounts = getAccounts();
            accounts.push(account);
            writeStorage('accounts', accounts);
        }

        await beginSession(account, true);
        showToast(data.nickname ? `${data.nickname}님, 환영해요!` : '카카오 로그인 완료!');
        return true;
    } catch (e) {
        console.error('카카오 로그인 처리 실패:', e);
        return false;
    }
}

// 화면 로드 시 실행
window.addEventListener('DOMContentLoaded', loadTodayRoutines);

// ==========================================
// 회원탈퇴 (실수 방지: 두 번 눌러야 실행)
// ==========================================
let isWithdrawArmed = false;
let withdrawArmTimerId = null;

function disarmWithdrawButton() {
    isWithdrawArmed = false;
    clearTimeout(withdrawArmTimerId);
    const label = document.getElementById('withdrawLabel');
    if (label) label.textContent = '회원탈퇴';
    const button = document.getElementById('withdrawButton');
    if (button) button.classList.remove('is-armed'); // 빨간 강조 끄기 (style.css)
}

async function handleWithdraw() {
    if (currentUser === null) return;
    if (typeof isDemoUser === 'function' && isDemoUser()) {
        showToast('시연용 계정은 탈퇴할 수 없어요.');
        return;
    }

    // 첫 번째 누름: 확인 안내
    if (!isWithdrawArmed) {
        isWithdrawArmed = true;
        document.getElementById('withdrawLabel').textContent = '정말 탈퇴할까요?\n한 번 더 누르면 모든 정보가 삭제돼요';
        document.getElementById('withdrawButton').classList.add('is-armed'); // 빨간 강조 켜기 (style.css)
        clearTimeout(withdrawArmTimerId);
        withdrawArmTimerId = setTimeout(disarmWithdrawButton, 4000);
        return;
    }
    disarmWithdrawButton();

    const userId = currentUser.userId;

    // (1) 서버(DB)에서 회원 삭제
    try {
        const response = await fetch(`${API_BASE_URL}/auth/account`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId })
        });
        const data = await response.json();
        if (!data.success) throw new Error(data.message);
    } catch (error) {
        console.error('회원탈퇴 실패:', error);
        showToast('탈퇴하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
        return;
    }

    // (2) 기기에 저장된 이 사용자의 기록과 계정 지우기
    userDataKeys.forEach(name => removeStorage(getUserKey(name)));
    writeStorage('accounts', getAccounts().filter(account => account.userId !== userId));

    // (3) 로그아웃 처리 (세션 삭제, 로그인 화면으로)
    logout();
    showToast('회원탈퇴가 완료되었어요. 이용해 주셔서 감사합니다.');
}

// ==========================================
// 일반 회원가입 / 로그인 (서버 MySQL USER 테이블)
// 결과: { ok: true } 또는 { ok: false, message }
// ==========================================
async function requestServerAuth(path, userId, password) {
    try {
        const response = await fetch(`${API_BASE_URL}/auth/${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId, password })
        });
        const data = await response.json();
        if (data.success) return { ok: true };
        return { ok: false, message: data.message || '요청을 처리하지 못했어요.' };
    } catch (error) {
        console.error('서버 인증 실패:', error);
        return { ok: false, message: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' };
    }
}
