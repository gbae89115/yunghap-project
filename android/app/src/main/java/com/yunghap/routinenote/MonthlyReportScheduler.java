package com.yunghap.routinenote;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Calendar;

// 매월 1일 오전 8시 "지난달 운동 기록이에요!" 알림 예약 담당
// - 웹(run-log.js · monthly-report.js)이 이번 달 운동 요약 문장을 넘겨 두면 저장했다가, 다음 달 1일 알림에 그대로 쓴다
// - 알림이 울리면 다음 달 1일로 다시 예약한다 (MonthlyReportReceiver)
// - 휴대폰을 다시 켜면 BootReceiver 가, 앱을 열면 MainActivity 가 다시 예약한다
public final class MonthlyReportScheduler {

    static final String PREFS_NAME = "monthly_run_report";
    static final String KEY_MONTH = "month"; // 요약한 달 'YYYY-MM'
    static final String KEY_TEXT = "text";   // 알림에 넣을 문장
    private static final int REQUEST_CODE = 4001;
    private static final int REPORT_HOUR = 8;

    private MonthlyReportScheduler() {
    }

    // 웹이 넘긴 이번 달 요약 문장을 저장한다
    public static void saveSummary(Context context, String month, String text) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_MONTH, month).putString(KEY_TEXT, text).apply();
    }

    // 다음 '1일 오전 8시'에 알림을 예약한다 (이미 예약돼 있으면 같은 알림으로 덮어쓴다)
    public static void scheduleNext(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        Calendar next = Calendar.getInstance();
        next.set(Calendar.DAY_OF_MONTH, 1);
        next.set(Calendar.HOUR_OF_DAY, REPORT_HOUR);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) {
            next.add(Calendar.MONTH, 1);
        }

        PendingIntent pendingIntent = buildPendingIntent(context);
        long at = next.getTimeInMillis();
        try {
            boolean canUseExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
            if (canUseExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pendingIntent);
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pendingIntent);
            }
        } catch (SecurityException e) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pendingIntent);
        }
    }

    private static PendingIntent buildPendingIntent(Context context) {
        Intent intent = new Intent(context, MonthlyReportReceiver.class);
        return PendingIntent.getBroadcast(
                context, REQUEST_CODE, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
