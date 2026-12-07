# 화이트리스트

닉네임과 공용 초대 코드를 받아 Vanilla Minecraft Java Edition 화이트리스트에 등록하는 작은 웹 앱입니다. 회원가입, 관리자 승인, 서버 소개는 없습니다. 외부 패키지 설치 없이 Node.js 22 이상으로 실행합니다.

## 가장 간단한 실행

마크 서버와 같은 머신에서 실행하는 구성을 권장합니다.

프라이빗 저장소이므로 서버의 GitHub 계정 또는 SSH 키에 이 저장소를 읽을 권한이 있어야 합니다. 아래는 SSH 방식입니다.

```sh
git clone git@github.com:gkdbs-l7/minecraft-whitelist.git
cd minecraft-whitelist
cp .env.example .env
# .env의 INVITE_CODE, RCON_PASSWORD, SERVER_ADDRESS를 입력
npm start
```

외부 npm 의존성이 없어서 `npm install`은 필요하지 않습니다. `.env`와 `data/`는 Git에서 제외되어 서버별 설정과 등록 기록은 저장소에 올라가지 않습니다.

## 서버에서 업데이트

```sh
cd minecraft-whitelist
git pull --ff-only origin main
```

실행 중인 앱 프로세스를 종료한 뒤 `npm start`로 다시 실행합니다. systemd나 다른 프로세스 관리자를 사용 중이면 해당 서비스를 재시작합니다. `.env`와 `data/`는 그대로 유지됩니다.

브라우저에서 http://127.0.0.1:3000 에 접속합니다. 설정이 비어 있으면 페이지는 열리지만 등록은 거부됩니다.

마크 서버의 `server.properties`는 다음처럼 설정하고 서버를 재시작합니다. RCON 비밀번호는 공용 초대 코드와 다르게 지정하세요.

```properties
online-mode=true
white-list=true
enable-rcon=true
rcon.port=25575
rcon.password=<강한 RCON 비밀번호>
```

`enforce-whitelist`는 접속 중인 플레이어 제거 정책에 맞게 별도로 정합니다. 웹 앱은 추가와 목록 조회만 실행하며, 서버 설정을 바꾸지 않습니다.

## 지인에게 공개하기

권장 배치는 HTTPS 리버스 프록시 → 로컬 Node 앱 → 로컬 RCON입니다. 외부에는 HTTPS만 공개하고 RCON 포트는 방화벽으로 차단하세요. `.env`의 `PUBLIC_ORIGIN`을 실제 웹 주소로 설정합니다. 다른 머신에서 직접 앱에 연결해야 할 때만 HOST를 변경합니다.

예시 Caddy 설정:

```caddyfile
whitelist.example.com {
  reverse_proxy 127.0.0.1:3000
}
```

이 경우 `.env`에 `PUBLIC_ORIGIN=https://whitelist.example.com`과 `TRUST_PROXY=loopback`을 설정합니다. TRUST_PROXY는 로컬 프록시가 전달 IP 헤더를 신뢰할 수 있게 덮어쓸 때만 사용합니다. 미설정 시 소켓 IP 기준으로 제한되어 프록시 뒤 사용자들이 같은 제한을 공유할 수 있습니다.

## Sites 미리보기와 연결

배포된 Sites는 기본적으로 소유자 전용 미리보기입니다. 실제 RCON은 TCP이므로 Sites Worker에서 직접 연결하지 않고 이 프로젝트의 Node 앱을 브리지로 실행합니다.

1. 마크 서버 옆에서 `.env`에 `MODE=bridge`, 별도의 긴 `BRIDGE_TOKEN`을 추가합니다. 나머지 INVITE_CODE/RCON 설정은 동일합니다.
2. `npm start`로 브리지를 실행하고 Sites가 접근할 수 있는 HTTPS 경로 또는 지원되는 사설 연결로 제공합니다. RCON 자체를 외부 공개하지 않습니다.
3. Sites 런타임 비밀 설정에 `BRIDGE_URL`과 같은 `BRIDGE_TOKEN`을 입력합니다. URL에는 경로나 토큰을 넣지 않습니다. 브리지는 `/health`, `/register`만 제공합니다.
4. 친구에게 공유하려면 Sites의 공개 범위도 변경해야 합니다. 소유자 전용 링크는 친구에게 열리지 않습니다.

지인용 실제 운영은 위의 단일 Node 앱 방식이 더 단순합니다. 초대 코드와 RCON 비밀번호는 브리지/Node 호스트에만 저장하며, 브라우저에는 포함하지 않습니다.

## 동작과 운영

- 초대 코드를 서버에서 확인한 뒤 닉네임 문법을 검사합니다. 마크 서버가 계정 조회를 처리합니다.
- 실제 `whitelist list`가 기준입니다. 추가 전후 목록을 확인합니다. 콘솔에서 추가한 사용자도 중복으로 처리합니다.
- RCON 응답이 끊기면 다시 조회해 반영 여부를 확인합니다. 확인이 안 되면 성공으로 표시하지 않습니다.
- IP당 10분간 8회 요청 제한입니다. 현재 단일 프로세스 메모리에 저장되어 재시작 시 초기화됩니다. 여러 인스턴스 배포용은 아닙니다.
- 등록 작업을 순서대로 처리합니다. 초대 코드, RCON 비밀번호와 IP는 기록에 저장하지 않습니다.
- `data/registrations.jsonl`에 닉네임, 시각, 등록 결과를 기록합니다. 이 디렉터리를 백업하세요.
- 코드 교체: `.env`의 INVITE_CODE 변경 후 프로세스 재시작. 기존 등록자는 유지됩니다.
- 제거: 기존 서버 콘솔에서 `whitelist remove 닉네임` 실행.
- 마크 계정 소유자 본인 인증은 하지 않습니다. 초대 코드를 아는 사람은 다른 닉네임도 등록할 수 있습니다.
- 웹의 연결 표시는 설정된 등록 서비스의 응답 상태입니다. 마크 서버의 현재 가동 여부는 실제 등록 시 확인합니다.

## 검증

```sh
npm test
npm run build
npm run validate
```

자동 검증은 초대 코드 거부, 명령 주입 차단, 요청 제한, 중복/동시 등록, 응답 유실, RCON 패킷 분할을 다룹니다. 실제 마크 서버 접속 정보가 제공되지 않아 운영 서버와의 통합 검증은 아직 하지 않았습니다.

구현 파일: `worker/index.js`(화면·Sites API), `server/index.mjs`(Node 웹/브리지), `server/service.mjs`(등록 처리), `server/rcon.mjs`(RCON).
