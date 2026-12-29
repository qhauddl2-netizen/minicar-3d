// 테스트용 APK 를 만들어 app/uridochampion-test.apk 로 꺼낸다. --store 를 붙이면 스토어용 AAB(와 확인용 정식 서명 APK). 자바는 Android Studio 에 들어 있는 것을 쓴다.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = dirname(fileURLToPath(import.meta.url)), env = { ...process.env }, jbr = 'C:/Program Files/Android/Android Studio/jbr', sdk = resolve(process.env.LOCALAPPDATA || '', 'Android/Sdk');
if (existsSync(jbr)) env.JAVA_HOME = jbr; if (!env.ANDROID_HOME && existsSync(sdk)) env.ANDROID_HOME = sdk;
const store = process.argv.includes('--store'), win = process.platform === 'win32', r = spawnSync(win ? `"${resolve(APP, 'android/gradlew.bat')}"` : './gradlew', [...(store ? ['bundleRelease', 'assembleRelease'] : ['assembleDebug']), '--no-daemon', '--console=plain', ...process.argv.slice(2).filter(a => a !== '--store')], { cwd: resolve(APP, 'android'), env, stdio: 'inherit', shell: win });
if (r.status !== 0) { console.error('빌드 실패', r.error || ''); process.exit(1); }
const out = resolve(APP, 'android/app/build/outputs'), take = (from, to) => { copyFileSync(resolve(out, from), resolve(APP, to)); console.log('완성: app/' + to); };
if (store) { take('bundle/release/app-release.aab', 'uridochampion-store.aab'); if (existsSync(resolve(out, 'apk/release/app-release.apk'))) take('apk/release/app-release.apk', 'uridochampion-release.apk'); else console.log('주의: 서명 열쇠가 없어 서명되지 않았습니다. 이 파일은 스토어에 올릴 수 없어요.'); }
else take('apk/debug/app-debug.apk', 'uridochampion-test.apk');
