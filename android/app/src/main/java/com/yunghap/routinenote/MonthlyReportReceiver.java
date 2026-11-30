package com.yunghap.routinenote;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import java.util.Calendar;
import java.util.Locale;

// 매월 1일 오전 8시: "지난달 운동 기록이에요!" 알림을 띄우고, 누르면 앱의 지난달 월간 운동 보고서가 열린다
// (런닝 보고서는 그 보고서 안의 버튼으로 이동)
public class MonthlyReportReceiver extends BroadcastReceiver {

    public static final String EXTRA_OPEN_RUN_REPORT = "openRunReport";
    private static final String CHANNEL_ID = "monthly_run_report";
    private static final int NOTIFICATION_ID = 4003;

    @Override
    public void onReceive(Context context, Intent intent) {
        // 다음 달 1일 알림을 먼저 예약해 둔다
        MonthlyReportScheduler.scheduleNext(context);

        // 지난달 'YYYY-MM'
        Calendar lastMonth = Calendar.getInstance();
        lastMonth.add(Calendar.MONTH, -1);
        String lastMonthKey = String.format(Locale.US, "%04d-%02d",
                lastMonth.get(Calendar.YEAR), lastMonth.get(Calendar.MONTH) + 1);

        // 앱이 지난달에 넘겨 둔 요약 문장이 있으면 그 문장을, 없으면 기본 문장을 쓴다
        SharedPreferences prefs = context.getSharedPreferences(MonthlyReportScheduler.PREFS_NAME, Context.MODE_PRIVATE);
        String savedMonth = prefs.getString(MonthlyReportScheduler.KEY_MONTH, "");
        String savedText = prefs.getString(MonthlyReportScheduler.KEY_TEXT, "");
        String text = lastMonthKey.equals(savedMonth) && !savedText.isEmpty()
                ? savedText
                : "지난달 운동 보고서가 준비됐어요. 눌러서 확인해 보세요.";

        createChannel(context);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.putExtra(EXTRA_OPEN_RUN_REPORT, true);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
                context, 4002, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_menu_my_calendar)
                .setContentTitle("지난달 운동 기록이에요!")
                .setContentText(text)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(openPendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException e) {
            // 알림 권한이 없으면 조용히 넘어간다
        }
    }

    private static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "월간 운동 보고서", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("매월 1일 오전 8시에 지난달 운동 기록을 알려 줘요");
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }
}
