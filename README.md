# Odan AI

PC에 설치된 **Gemma 4 (Ollama / Open WebUI)** 에 **Tailscale**을 통해 스마트폰(Android / iOS)에서 안전하게 접속해 토큰 제한 없이 사용할 수 있는 Gemini 스타일 모바일 앱입니다.

## 주요 기능
- **실시간 스트리밍 채팅 + 마크다운/코드 하이라이팅** (코드 블록 원터치 복사)
- **Ollama 직접 연결 & Open WebUI(OpenAI 호환) 모두 지원**
- **이미지/카메라 첨부** (Gemma 4 멀티모달 비전 지원)
- **대화 기록 로컬 저장 및 채팅방 검색/이름 변경/삭제**
- **음성 출력(TTS)** 및 **음성 입력(STT)**

---

## 1. PC에서 Tailscale 외부(LTE/5G) 접속 열기

PC와 스마트폰 모두에 **Tailscale**을 설치하고 같은 계정으로 로그인합니다.

### 방법 A: Ollama 직접 연결 (권장 — 가장 빠르고 간편함)
PC PowerShell에서 아래 명령어를 실행하면 내 Tailscale 네트워크 전용 HTTPS 주소가 생성됩니다:
```powershell
tailscale serve --bg 11434
```
출력된 주소(예: `https://my-pc.tailnet-xxxx.ts.net`)를 앱의 **설정 → PC 서버 주소(Base URL)** 에 입력하고 **Ollama 직접 연결**을 선택하세요.

### 방법 B: Docker Open WebUI 연결
Open WebUI가 `3000` (또는 `8080`) 포트에서 실행 중이라면:
```powershell
tailscale serve --bg 3000
```
Open WebUI 웹에서 `프로필 → 설정 → 계정 → API Key`를 복사한 뒤, 앱 설정에서 **Open WebUI / OpenAI**를 선택하고 주소와 API 키를 입력하세요.

> 참고: 만약 `tailscale serve` 대신 Tailscale IP(`http://100.x.x.x:11434`)를 직접 쓰려면 PC에서 환경변수 `OLLAMA_HOST=0.0.0.0:11434`가 설정되어 있어야 합니다.

---

## 2. 스마트폰에서 바로 실행하기 (Expo Go)

1. 스마트폰(Android Play Store / iOS App Store)에 **Expo Go** 앱을 설치합니다.
2. PC에서 이 프로젝트 폴더로 이동해 개발 서버를 실행합니다:
   ```powershell
   npx expo start
   ```
   *(외부 LTE/5G에서 Expo Go로 개발 서버에 접속할 때는 `npx expo start --tunnel` 사용)*
3. 터미널에 표시되는 QR 코드를 스마트폰 카메라(iOS) 또는 Expo Go 앱(Android)으로 스캔합니다.

---

## 3. GitHub에 APK 자동 빌드·버전 관리 & 앱 내 즉시 업데이트

이 프로젝트에는 **GitHub Actions**([build-apk.yml](.github/workflows/build-apk.yml))와 **앱 내 업데이트 확인 기능**이 포함되어 있습니다.

### 최초 1회 연결
1. GitHub에 새 저장소(예: `내아이디/odan-ai`)를 생성하고 이 폴더를 푸시합니다:
   ```powershell
   git init
   git add .
   git commit -m "feat: initial Odan AI v1.0.0"
   git branch -M main
   git remote add origin https://github.com/내아이디/odan-ai.git
   git push -u origin main
   git tag v1.0.0
   git push origin v1.0.0
   ```
2. `v1.0.0` 태그가 푸시되면 GitHub Actions가 자동으로 `OdanAI-v1.0.0.apk`를 빌드해 **GitHub Releases**에 업로드합니다.
3. 폰에 설치한 **Odan AI** 앱 → **설정(⚙)** → **GitHub 저장소**에 `내아이디/odan-ai`를 저장하면, 이후 새 버전이 올라올 때마다 앱 상단에 업데이트 알림이 뜨고 눌러서 바로 `.apk`를 내려받아 덮어쓰기 업데이트할 수 있습니다.

### 새 버전 배포 (1줄 명령)
```powershell
npm run bump:patch   # 1.0.0 -> 1.0.1 및 Android versionCode 자동 증가
git add -A
git commit -m "release: v1.0.1"
git tag v1.0.1
git push origin main --tags
```

> **Android 덮어쓰기 업데이트 팁 (권장)**
> 기존 설치된 앱 위에 데이터를 유지한 채 새 `.apk`를 덮어쓰려면 서명 키가 같아야 합니다. GitHub Actions에서 일관된 서명 키를 쓰려면:
> 1. PC에서 키스토어 생성: `keytool -genkeypair -v -keystore odan-release.keystore -alias odan -keyalg RSA -keysize 2048 -validity 10000`
> 2. Base64 변환 후 GitHub 저장소 `Settings → Secrets and variables → Actions`에 `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` 4개를 등록하면 이후 모든 릴리스가 동일한 서명 키로 빌드됩니다.

---

## 4. Expo EAS 빌드 (iOS / Android 클라우드 빌드 대안)

```powershell
npm install -g eas-cli
eas login
eas build -p android --profile preview   # Android APK 생성
eas build -p ios                         # iOS IPA 생성 (Apple 개발자 계정 필요)
```
