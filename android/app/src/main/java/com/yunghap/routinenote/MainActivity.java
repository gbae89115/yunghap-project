package com.yunghap.routinenote;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.os.LocaleListCompat;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends AppCompatActivity {

    // assets 폴더의 index.html을 https 주소처럼 연다 (카카오 지도는 http/https 주소에서만 동작)
    private static final String START_URL = "https://appassets.androidplatform.net/assets/index.html";

    // 상태바·내비게이션바 바탕색 (style.css / tailwind 색상과 맞춤)
    private static final int COLOR_BRAND_600 = Color.parseColor("#2563eb"); // 라이트 모드 헤더
    private static final int COLOR_SLATE_900 = Color.parseColor("#0f172a"); // 다크 모드 헤더·하단 탭

    // 위치 권한 요청 번호 (알림 권한 요청 번호 1 과 겹치지 않게)
    private static final int LOCATION_REQUEST_CODE = 2001;

    private WebView webView;
    private FrameLayout root;
    private View bottomBarBackground;
    private WindowInsetsControllerCompat barController;

    // 웹 화면이 다 뜰 때까지 시작 화면(스플래시)을 보여 준다
    private boolean isWebReady = false;

    // 매월 1일 보고서 알림을 눌러서 열었는지 / 웹 화면을 다 읽었는지
    private boolean pendingOpenRunReport = false;
    private boolean isPageLoaded = false;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 0. 시작 화면: 파란 배경 + R 로고 (themes.xml 의 Theme.RoutineNote.Starting)
        //    웹 화면이 준비되면 닫히고, 늦어져도 3초 뒤에는 닫는다
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        splashScreen.setKeepOnScreenCondition(() -> !isWebReady);
        new Handler(Looper.getMainLooper()).postDelayed(() -> isWebReady = true, 3000);

        super.onCreate(savedInstanceState);

        // 앱 언어를 한국어로 고정: 폰이 영어여도 날짜·시간 선택 창 등이 한국어로 나온다
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags("ko"));

        // 1. 화면 구성: 브랜드색 바탕 위에 웹뷰를 올린다
        //    - 위쪽 상태바 영역: 헤더와 같은 파란색(brand-600) + 흰 아이콘
        //    - 아래쪽 내비게이션바 영역: 하단 탭과 같은 흰색
        root = new FrameLayout(this);

        webView = new WebView(this);
        webView.setBackgroundColor(COLOR_SLATE_900); // 웹 화면이 그려지기 전 하얀 화면이 번쩍이지 않게
        FrameLayout.LayoutParams webParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        root.addView(webView, webParams);

        bottomBarBackground = new View(this);
        FrameLayout.LayoutParams bottomParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM);
        root.addView(bottomBarBackground, bottomParams);

        setContentView(root);

        barController = WindowCompat.getInsetsController(getWindow(), root);
        applyBarTheme(false); // 처음에는 라이트 모드 색으로 시작

        // 상태바·내비게이션바를 뺀 나머지 영역에만 웹뷰를 둔다
        // (웹뷰에 padding을 주면 웹 화면 높이가 어긋나서 margin으로 자리를 비운다)
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            webParams.setMargins(bars.left, bars.top, bars.right, bars.bottom);
            webView.setLayoutParams(webParams);
            bottomParams.height = bars.bottom;
            bottomBarBackground.setLayoutParams(bottomParams);
            return WindowInsetsCompat.CONSUMED;
        });

        // 2. assets 폴더 파일을 https://appassets.androidplatform.net/assets/... 로 제공하는 도구
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        // 3. 웹 기능 켜기
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);    // 자바스크립트 (카카오 지도, 캘린더 등)
        settings.setDomStorageEnabled(true);    // localStorage (루틴 데이터 저장)
        settings.setGeolocationEnabled(true);   // GPS 운동 기록

        // 페이지가 요청하는 파일을 assets에서 찾아서 돌려준다
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // 앱 화면으로 돌아오면 지나온 바깥 페이지(카카오 로그인 등) 기록을 지운다
                // → 뒤로 버튼을 눌러도 카카오 로그인 페이지로 되돌아가지 않는다
                if (url != null && url.startsWith(START_URL)) {
                    view.clearHistory();
                    isPageLoaded = true;
                    // 보고서 알림을 눌러서 앱을 열었으면 지난달 보고서를 띄운다
                    if (pendingOpenRunReport) {
                        pendingOpenRunReport = false;
                        view.postDelayed(MainActivity.this::openRunReportInWeb, 300);
                    }
                }
                // 페이지를 다 읽은 뒤 화면이 그려질 시간을 조금 주고 시작 화면을 닫는다
                view.postDelayed(() -> isWebReady = true, 200);
            }
        });

        // 서비스워커(sw.js)가 요청하는 파일도 assets에서 찾게 한다
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
        });

        // alert() 창 표시, 웹페이지의 위치 요청 처리
        // 휴대폰 위치 권한이 있을 때만 웹에 위치를 알려 준다
        // (권한은 앱을 켤 때가 아니라 러닝을 처음 시작할 때 묻는다 → requestLocationPermission)
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, hasLocationPermission(), false);
            }
        });

        // 웹(index.html)에서 다크 모드가 바뀌면 RoutineNoteApp.setDarkMode(true/false)로 알려 준다
        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void setDarkMode(boolean isDark) {
                runOnUiThread(() -> applyBarTheme(isDark));
            }

            // 웹(app.js)이 "앞으로 울릴 운동 알림 목록"(JSON)을 넘기면 안드로이드 알람으로 예약한다
            // 앱이 꺼져 있어도 정한 시간에 알림이 뜬다 (WorkoutAlarmScheduler)
            @JavascriptInterface
            public void setWorkoutAlarms(String alarmsJson) {
                WorkoutAlarmScheduler.setAlarms(getApplicationContext(), alarmsJson);
            }

            // 지금 알림을 받을 수 있는 상태인지 (알림 시간을 정할 때 웹이 확인한다)
            @JavascriptInterface
            public boolean isNotificationAllowed() {
                return NotificationHelper.isAllowed(MainActivity.this);
            }

            // 알림이 꺼져 있을 때 한국어 안내 창으로 다시 물어본다
            @JavascriptInterface
            public void askNotificationPermission() {
                runOnUiThread(() -> NotificationHelper.askAgain(MainActivity.this));
            }

            // 러닝 중에는 화면이 꺼지지 않게 한다 (화면이 꺼지면 GPS 기록이 끊길 수 있음)
            // 러닝 시작 → true, 일시정지·종료·초기화 → false
            @JavascriptInterface
            public void setKeepScreenOn(boolean on) {
                runOnUiThread(() -> {
                    if (on) {
                        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    } else {
                        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    }
                });
            }

            // 러닝 시작 → 알림창에 "킬로미터 / 시간 / 평균 페이스" 카드를 띄운다
            @JavascriptInterface
            public void startRunNotification() {
                try {
                    ContextCompat.startForegroundService(MainActivity.this,
                            new Intent(MainActivity.this, RunTrackingService.class));
                } catch (RuntimeException e) {
                    // 알림을 띄우지 못해도 러닝 기록 자체는 계속된다
                }
            }

            // 1초마다 새 기록으로 알림 갱신 (km: "0.19", time: "2:06", pace: "10'49\"")
            @JavascriptInterface
            public void updateRunNotification(String km, String time, String pace) {
                RunNotification.update(getApplicationContext(), km, time, pace);
            }

            // 일시정지·종료·초기화 → 알림 닫기
            @JavascriptInterface
            public void stopRunNotification() {
                stopService(new Intent(MainActivity.this, RunTrackingService.class));
            }

            // 이번 달 런닝 요약 문장을 저장해 둔다 → 다음 달 1일 오전 8시 알림에 쓰인다 (run-log.js)
            @JavascriptInterface
            public void setMonthlyRunSummary(String month, String text) {
                MonthlyReportScheduler.saveSummary(getApplicationContext(), month, text);
            }

            // 위치 권한이 이미 허용되어 있는지
            @JavascriptInterface
            public boolean hasLocationPermission() {
                return MainActivity.this.hasLocationPermission();
            }

            // 위치 권한 창을 띄운다. 결과는 웹의 onLocationPermissionResult(true/false)로 알려 준다
            @JavascriptInterface
            public void requestLocationPermission() {
                runOnUiThread(() -> requestPermissions(new String[]{
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                }, LOCATION_REQUEST_CODE));
            }
        }, "RoutineNoteApp");

        // 4. 휴대폰 권한 요청 (처음 실행할 때): 알림(안드로이드 13 이상)만 묻는다
        //    위치 권한은 러닝을 처음 시작할 때 묻는다 (requestLocationPermission)
        NotificationHelper.requestAtStartup(this, new String[0]);

        // 5. 루틴노트 화면 열기
        //    매월 1일 런닝 보고서 알림을 예약해 두고, 그 알림을 눌러서 열었으면 보고서를 띄울 준비를 한다
        MonthlyReportScheduler.scheduleNext(getApplicationContext());
        pendingOpenRunReport = getIntent().getBooleanExtra(MonthlyReportReceiver.EXTRA_OPEN_RUN_REPORT, false);
        webView.loadUrl(START_URL);

        // 6. 뒤로가기 버튼: 먼저 웹 화면(app.js 의 handleAppBack)에 맡긴다
        //    - 열린 창 닫기 / 이전 탭으로 이동 / 초기값 설정 이전 단계 → 웹이 처리하고 "true"
        //    - 처음 화면에서 두 번 눌렀을 때 → "false" 를 받아 앱 종료
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                        "(typeof handleAppBack === 'function') ? handleAppBack() : false",
                        result -> {
                            if ("true".equals(result)) return;
                            if (webView.canGoBack()) {
                                webView.goBack();
                            } else {
                                finish();
                            }
                        });
            }
        });
    }

    // 앱이 이미 켜져 있을 때 보고서 알림을 누르면 여기로 들어온다
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (!intent.getBooleanExtra(MonthlyReportReceiver.EXTRA_OPEN_RUN_REPORT, false)) return;
        if (isPageLoaded) {
            openRunReportInWeb();
        } else {
            pendingOpenRunReport = true;
        }
    }

    // 웹(run-log.js)의 지난달 보고서 화면을 연다
    private void openRunReportInWeb() {
        webView.evaluateJavascript(
                "(typeof openRunReportFromNotification === 'function') && openRunReportFromNotification()",
                null);
    }

    // 위치 권한(정확한 위치 또는 대략적인 위치)이 허용되어 있는지
    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    // 위치 권한 창에서 고른 결과를 웹(kakao-map.js)에 알려 준다
    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != LOCATION_REQUEST_CODE) return;
        boolean granted = hasLocationPermission();
        webView.evaluateJavascript(
                "(typeof onLocationPermissionResult === 'function') && onLocationPermissionResult(" + granted + ")",
                null);
    }

    // 상태바·내비게이션바 색을 웹 화면의 라이트/다크 모드에 맞춘다
    private void applyBarTheme(boolean isDark) {
        root.setBackgroundColor(isDark ? COLOR_SLATE_900 : COLOR_BRAND_600);
        bottomBarBackground.setBackgroundColor(isDark ? COLOR_SLATE_900 : Color.WHITE);
        barController.setAppearanceLightStatusBars(false);       // 상태바 아이콘: 항상 흰색
        barController.setAppearanceLightNavigationBars(!isDark); // 내비게이션바 아이콘: 라이트=어둡게, 다크=밝게
    }
}