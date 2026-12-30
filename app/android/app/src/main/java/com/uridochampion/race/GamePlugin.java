package com.uridochampion.race;

import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

/** 경기 중 화면 꺼짐 방지 · 번개 받기용 보상형 광고 */
@CapacitorPlugin(name = "Game")
public class GamePlugin extends Plugin {

    private static final long LOAD_LIMIT = 15000;                          // 광고를 기다리는 시간(ms)
    private boolean adsReady = false;
    private boolean earned = false;

    @PluginMethod
    public void keepAwake(PluginCall call) {
        final boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** 광고를 불러와 보여 준다. result: done(끝까지 봐서 보상을 받음) · closed(중간에 닫음) · fail(광고 없음). 버튼을 누르기 전에는 광고를 부르지 않는다 */
    @PluginMethod
    public void rewardAd(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!adsReady) {
                adsReady = true;
                // 누구나 보는 게임이므로 전체 이용가 광고만 받는다
                MobileAds.setRequestConfiguration(new RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G).build());
                MobileAds.initialize(getContext());
            }
            final boolean[] over = { false };                                       // 답을 이미 보냈거나 광고를 띄웠는가
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (over[0]) return;
                over[0] = true;
                finish(call, "fail");
            }, LOAD_LIMIT);
            RewardedAd.load(getContext(), BuildConfig.REWARD_UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(RewardedAd ad) {
                    if (over[0]) return;
                    over[0] = true;
                    show(ad, call);
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    if (over[0]) return;
                    over[0] = true;
                    finish(call, "fail");
                }
            });
        });
    }

    private void show(RewardedAd ad, PluginCall call) {
        earned = false;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                finish(call, earned ? "done" : "closed");
            }

            @Override
            public void onAdFailedToShowFullScreenContent(AdError error) {
                finish(call, "fail");
            }
        });
        ad.show(getActivity(), reward -> earned = true);
    }

    private void finish(PluginCall call, String result) {
        call.resolve(new JSObject().put("result", result));
    }
}
