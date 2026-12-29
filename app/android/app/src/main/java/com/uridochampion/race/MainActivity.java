package com.uridochampion.race;

import android.os.Bundle;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GamePlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().getWebView().getSettings().setTextZoom(100); // 휴대폰 글자 크기 설정이 커도 버튼이 밀리지 않게
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    /** 상태바는 숨기고(위에서 쓸어내리면 잠깐 보임) 뒤로 가기가 있는 아래쪽 막대는 남긴다 */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.statusBars());
    }
}
