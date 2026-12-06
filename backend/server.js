const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// MySQL 커넥션 풀 설정 (Aiven 전용 포트 및 SSL 강제)
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER || 'avnadmin',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'defaultdb',
  port: parseInt(process.env.DB_PORT, 10) || 10710,
  connectTimeout: 20000, // 타임아웃 여유시간 20초 지정
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  ssl: {
    rejectUnauthorized: false
  }
});

// 메인 루트 확인
app.get('/', (req, res) => {
  res.send('🚀 RoutineNote API Server is Running!');
});

// 1. 오늘 루틴 목록 및 운동 일지 조회 API
app.get('/api/workout/today', async (req, res) => {
  const userId = req.query.userId || 'dadad';
  const today = new Date().toISOString().split('T')[0];

  try {
    let [logs] = await pool.query(
      'SELECT * FROM WORKOUT_LOG WHERE user_id = ? AND workout_date = ?',
      [userId, today]
    );

    let logId;
    if (logs.length === 0) {
      const [result] = await pool.query(
        'INSERT INTO WORKOUT_LOG (user_id, workout_date, is_completed, current_streak) VALUES (?, ?, FALSE, 0)',
        [userId, today]
      );
      logId = result.insertId;
    } else {
      logId = logs[0].log_id;
    }

    const [routines] = await pool.query(
      'SELECT selection_id, routine_type, routine_name, is_checked, confirmed_at FROM TODAY_ROUTINE_SELECTION WHERE log_id = ?',
      [logId]
    );

    res.json({ success: true, logId, today, routines });
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 2. 루틴 체크/해제 API
app.post('/api/workout/check', async (req, res) => {
  const { selectionId, isChecked } = req.body;

  try {
    const confirmedAt = isChecked ? new Date() : null;
    await pool.query(
      'UPDATE TODAY_ROUTINE_SELECTION SET is_checked = ?, confirmed_at = ? WHERE selection_id = ?',
      [isChecked, confirmedAt, selectionId]
    );

    res.json({ success: true, message: '루틴 상태가 업데이트 되었습니다.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// 3. GPS 런닝 기록 저장 API
app.post('/api/workout/gps', async (req, res) => {
  const { selectionId, distance, calories, routePath, userId } = req.body;

  try {
    // USER 테이블에 있는 회원(카카오·시연 계정)만 기록에 연결한다.
    // 기기에만 있는 일반 계정은 user_id 없이 저장한다 (외래키 오류 방지).
    let linkedUserId = null;
    if (userId) {
      const [users] = await pool.query('SELECT user_id FROM `USER` WHERE user_id = ?', [userId]);
      if (users.length > 0) linkedUserId = userId;
    }

    const [result] = await pool.query(
      'INSERT INTO GPS_LOG (selection_id, user_id, distance, calories, route_path) VALUES (?, ?, ?, ?, ?)',
      [selectionId || null, linkedUserId, distance || 0, calories || 0, JSON.stringify(routePath || [])]
    );

    if (selectionId) {
      await pool.query(
        'UPDATE TODAY_ROUTINE_SELECTION SET is_checked = TRUE, confirmed_at = NOW() WHERE selection_id = ?',
        [selectionId]
      );
    }

    res.json({ success: true, gpsId: result.insertId, linked: linkedUserId !== null, message: 'GPS 기록 저장 완료' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 4. 카카오 로그인 (REST API 방식)
//    키·시크릿은 Render 환경변수에만 둔다
// ==========================================
const APP_URL = 'https://appassets.androidplatform.net/assets/index.html';

// 앱 주소로 돌아가기: 서버 리다이렉트 대신 페이지에서 이동해야 앱이 가로챌 수 있다
function backToApp(res, hash) {
  const target = `${APP_URL}#${hash}`;
  res.send(`<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:sans-serif;text-align:center;padding-top:40vh">로그인 처리 중...
<script>location.replace(${JSON.stringify(target)});</script></body></html>`);
}

// 4-1. 앱이 이 주소로 오면 카카오 로그인 페이지로 보낸다
app.get('/api/auth/kakao/login', (req, res) => {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.KAKAO_REST_API_KEY,
    redirect_uri: process.env.KAKAO_REDIRECT_URI,
  });
  res.redirect(`https://kauth.kakao.com/oauth/authorize?${params}`);
});

// 4-2. 카카오가 인가 코드를 들고 돌아오는 곳
app.get('/api/auth/kakao/callback', async (req, res) => {
  const { code, error } = req.query;
  if (error || !code) {
    return backToApp(res, `kakaoError=${encodeURIComponent(error || 'no_code')}`);
  }

  try {
    // (1) 인가 코드로 토큰 받기
    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env.KAKAO_REST_API_KEY,
        client_secret: process.env.KAKAO_CLIENT_SECRET,
        redirect_uri: process.env.KAKAO_REDIRECT_URI,
        code,
      }),
    });
    const token = await tokenRes.json();
    if (!token.access_token) throw new Error(token.error_description || 'token_failed');

    // (2) 토큰으로 사용자 정보 조회
    const meRes = await fetch('https://kapi.kakao.com/v2/user/me', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const me = await meRes.json();
    if (!me.id) throw new Error('user_info_failed');

    const userId = `kakao_${me.id}`;
    const nickname = (me.kakao_account && me.kakao_account.profile && me.kakao_account.profile.nickname) || '';

    // (3) USER 테이블에 회원 저장 (이미 있으면 그대로)
    await pool.query(
      "INSERT IGNORE INTO `USER` (user_id, password, provider) VALUES (?, NULL, 'KAKAO')",
      [userId]
    );

    // (4) 앱으로 돌려보내기
    const payload = encodeURIComponent(JSON.stringify({ userId, nickname }));
    backToApp(res, `kakaoLogin=${payload}`);
  } catch (e) {
    console.error('Kakao login error:', e.message);
    backToApp(res, 'kakaoError=login_failed');
  }
});

// ==========================================
// 5. 회원탈퇴: 카카오 연결 끊기 + DB에서 회원 삭제
//    (BODY_RECORD, DIET_GOAL, WORKOUT_LOG는 CASCADE로 함께 삭제됨)
// ==========================================
app.delete('/api/auth/account', async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) {
    return res.status(400).json({ success: false, message: 'userId가 필요합니다.' });
  }
  // 시연·기본 계정은 지우지 않는다
  if (['testuser', 'dadad'].includes(userId)) {
    return res.status(403).json({ success: false, message: '시연용 계정은 삭제할 수 없습니다.' });
  }

  try {
    // (1) 카카오 회원이면 카카오 연결 끊기 (어드민 키는 Render 환경변수에만)
    if (userId.startsWith('kakao_') && process.env.KAKAO_ADMIN_KEY) {
      const unlinkRes = await fetch('https://kapi.kakao.com/v1/user/unlink', {
        method: 'POST',
        headers: {
          Authorization: `KakaoAK ${process.env.KAKAO_ADMIN_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
        },
        body: new URLSearchParams({
          target_id_type: 'user_id',
          target_id: userId.replace('kakao_', ''),
        }),
      });
      if (!unlinkRes.ok) console.warn('Kakao unlink failed:', await unlinkRes.text());
    }

    // (2) DB에서 회원 삭제
    const [result] = await pool.query('DELETE FROM `USER` WHERE user_id = ?', [userId]);
    res.json({ success: true, deleted: result.affectedRows });
  } catch (error) {
    console.error('Withdraw error:', error.message);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==========================================
// 6. 일반 회원가입 / 로그인
//    비밀번호는 Node 기본 crypto.scrypt 로 해시해서 저장한다 (원래 비밀번호는 저장하지 않음)
//    저장 형식: scrypt$<salt hex>$<hash hex>
// ==========================================
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, hashHex] = stored.split('$');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function checkCredentialFormat(userId, password) {
  if (typeof userId !== 'string' || !/^[a-zA-Z0-9_]{4,20}$/.test(userId)) return '아이디는 영문, 숫자, _ 로 4~20자여야 해요.';
  if (typeof password !== 'string' || password.length < 6) return '비밀번호는 6자 이상 입력해 주세요.';
  return '';
}

// 6-1. 회원가입
app.post('/api/auth/signup', async (req, res) => {
  const { userId, password } = req.body || {};
  const formatError = checkCredentialFormat(userId, password);
  if (formatError) return res.status(400).json({ success: false, message: formatError });

  try {
    const [rows] = await pool.query('SELECT user_id FROM `USER` WHERE user_id = ?', [userId]);
    if (rows.length > 0) return res.status(409).json({ success: false, message: '이미 사용 중인 아이디예요.' });

    await pool.query(
      "INSERT INTO `USER` (user_id, password, provider) VALUES (?, ?, 'LOCAL')",
      [userId, hashPassword(password)]
    );
    res.json({ success: true, userId, provider: 'LOCAL' });
  } catch (error) {
    console.error('Signup error:', error.message);
    res.status(500).json({ success: false, message: '가입 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
});

// 6-2. 로그인
app.post('/api/auth/login', async (req, res) => {
  const { userId, password } = req.body || {};
  const wrong = { success: false, message: '아이디 또는 비밀번호가 맞지 않아요.' };
  if (typeof userId !== 'string' || typeof password !== 'string') return res.status(400).json(wrong);

  try {
    const [rows] = await pool.query('SELECT user_id, password, provider FROM `USER` WHERE user_id = ?', [userId]);
    // 카카오 회원(비밀번호 없음)은 일반 로그인 불가
    if (rows.length === 0 || !verifyPassword(password, rows[0].password)) return res.status(401).json(wrong);
    res.json({ success: true, userId: rows[0].user_id, provider: 'LOCAL' });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ success: false, message: '로그인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});