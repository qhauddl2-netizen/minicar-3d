# 우리도챔피언 안드로이드 앱

웹 게임(`../index.html`, `../src`)을 그대로 묶어 안드로이드 앱으로 만드는 폴더입니다. 게임을 고칠 때는 **웹 쪽만** 고치고, 앱은 아래 명령으로 다시 만들면 됩니다.

## 만들기

```
cd app
npm install                     # 처음 한 번
npm run apk                     # → app/uridochampion-test.apk
npm run apk -- --offline        # 자바의 인터넷 연결이 막힌 PC 에서 (필요한 파일이 이미 받아져 있을 때)
```

Android Studio 가 깔려 있어야 합니다(자바와 SDK 를 거기서 가져다 씁니다). 코드를 직접 보려면 Android Studio 에서 `app/android` 폴더를 엽니다.

## 구성

| 파일 | 하는 일 |
|---|---|
| `build.mjs` | 웹 코드 + three.js · Firebase · 글꼴을 `www/` 로 묶는다. 외부 주소가 남아 있으면 멈춘다 |
| `native-entry.js` | 뒤로 가기·진동·화면 켜둠을 `window.NATIVE` 로 연결하고 게임을 시작한다 |
| `capacitor.config.json` | 앱 이름과 앱 ID |
| `android/` | 안드로이드 프로젝트(아이콘, 시작 화면, 전체 화면, 화면 꺼짐 방지) |
| `../src/platform.js` | 게임 코드가 앱 기능을 부르는 창구. 웹에서는 아무 일도 하지 않는다 |

## 꼭 지킬 것

- **게임 규칙이 바뀌면 `../src/version.js` 의 `GAME_VERSION` 을 1 올립니다.** 웹은 바로 바뀌지만 앱은 사용자가 업데이트해야 바뀌므로, 번호가 다르면 같은 방에 들어가지 못하게 막습니다. 잊으면 `npm test` 가 알려 줍니다.
- 스토어에 새로 올릴 때마다 `android/app/build.gradle` 의 `versionCode` 를 1 올립니다.
- 앱 ID `com.uridochampion.race` 는 **스토어에 올린 뒤에는 바꿀 수 없습니다.**
- Capacitor 8 을 씁니다. 9 로 올리려면 Android SDK 37 과 Gradle 9 를 새로 받아야 합니다.
- 지금 APK 는 테스트용 서명입니다. 스토어에는 정식 서명한 AAB 를 올려야 하고, 서명 파일은 잃어버리면 안 되며 저장소에 넣지 않습니다.
