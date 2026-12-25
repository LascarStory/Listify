# NAS에 Listify 설치하기

Docker가 돌아가는 NAS 한 대에 앱, 데이터베이스, 매일 백업을 함께 올리는 방법입니다. Synology(Container Manager), QNAP(Container Station), Unraid, TrueNAS SCALE, 일반 리눅스 서버에서 같은 방식으로 동작합니다.

## 필요한 것

- Docker Compose v2를 쓸 수 있는 NAS. CPU는 x86-64(Intel, AMD)와 ARM64를 지원합니다. 32비트 ARM 모델은 지원하지 않습니다.
- 여유 메모리 1GB 이상. 실행 중에는 앱과 데이터베이스를 합쳐 300MB 안팎을 씁니다. NAS에서 직접 이미지를 빌드할 때만 잠시 2GB 정도가 필요합니다.
- SSH 접속. NAS 관리 화면의 Compose 기능으로도 할 수 있지만, 아래는 SSH 기준입니다.

## 1. 내려받기

```bash
cd /volume1/docker          # NAS의 저장 볼륨 아래 원하는 위치
git clone https://github.com/LascarStory/Listify.git listify
cd listify/deploy
cp .env.example .env
```

## 2. 설정 채우기

`.env`를 열어 아래 세 값을 채웁니다.

| 값                   | 넣을 내용                                                                          |
| -------------------- | ---------------------------------------------------------------------------------- |
| `APP_URL`            | 사람들이 브라우저에 입력할 주소. 예: `https://listify.example.com`                 |
| `POSTGRES_PASSWORD`  | `openssl rand -hex 32`로 만든 값                                                   |
| `BETTER_AUTH_SECRET` | `openssl rand -hex 32`로 한 번 더 만든 다른 값. 바꾸면 모든 사람이 로그아웃됩니다. |

`APP_URL`은 실제 접속 주소와 정확히 같아야 합니다. 다르면 로그인과 저장이 거부됩니다. 집 안에서만 쓸 때는 `http://NAS주소:3000`처럼 적습니다.

나머지는 필요할 때만 바꿉니다.

| 값                  | 설명                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `LISTIFY_PORT`      | NAS에서 쓸 포트. 다른 서비스가 3000을 쓰고 있으면 바꿉니다.                                  |
| `DATA_DIR`          | 데이터베이스와 백업이 저장될 폴더. 기본값은 `deploy/data`입니다.                             |
| `SIGNUP`            | `closed`로 두면 새 계정을 만들 수 없습니다. 초대 링크로 가입 없이 참여하는 것은 계속 됩니다. |
| `CLIENT_IP_HEADER`  | Cloudflare Tunnel 뒤에서는 `cf-connecting-ip`로 바꿉니다.                                    |
| `ANTHROPIC_API_KEY` | 넣으면 준비물 목록의 "AI로 초안 만들기"가 켜집니다. 비워 두면 그 버튼이 보이지 않습니다.     |

## 3. 실행

```bash
docker compose up -d --build
docker compose ps
```

처음에는 NAS에서 이미지를 빌드하므로 몇 분 걸립니다. `app`이 `healthy`로 바뀌면 `http://NAS주소:3000`에서 열립니다. 데이터베이스 표는 앱이 시작할 때 스스로 만들고, 업데이트 때도 스스로 맞춥니다.

첫 계정을 만든 뒤 혼자 또는 아는 사람끼리만 쓸 계획이면 `.env`에서 `SIGNUP=closed`로 바꾸고 `docker compose up -d`를 다시 실행하세요.

### Synology에서 다른 점

DSM 7.1의 Docker 패키지(20.10)로 설치해 확인한 내용입니다.

- `docker compose`가 없고 구버전 `docker-compose`만 있습니다. 이 문서의 명령을 `sudo docker-compose …`로 바꿔 쓰면 됩니다.
- git이 없습니다. 1번 대신 소스를 압축 파일로 받습니다. 업데이트할 때는 `deploy/.env`와 `deploy/data`를 남기고 나머지 파일을 새로 받은 것으로 덮어씁니다.

  ```bash
  mkdir -p /volume1/docker/listify && cd /volume1/docker/listify
  curl -L https://github.com/LascarStory/Listify/archive/HEAD.tar.gz | tar xz --strip-components=1
  ```

- DSM 방화벽을 켜 두었다면 포트를 허용해야 열립니다. 제어판 → 보안 → 방화벽에서 TCP 3000을 집 안 대역(예: 192.168.0.0/255.255.255.0)에만 허용하는 규칙을 추가합니다.
- Celeron급 CPU에서는 첫 빌드에 10분쯤 걸립니다.

## 4. 집 밖에서 접속하기

초대 링크를 받은 사람이 휴대폰에서 열 수 있어야 하므로 보통은 인터넷 주소가 필요합니다. 둘 중 하나를 고릅니다.

### 방법 A. Cloudflare Tunnel (권장)

공유기 포트를 열지 않고, 집 IP 주소도 드러나지 않습니다. Cloudflare에 등록된 도메인이 필요합니다.

1. Cloudflare Zero Trust의 Networks → Tunnels에서 터널을 만들고 토큰을 복사합니다.
2. 그 터널의 Public Hostname에 원하는 주소(예: `listify.example.com`)를 추가하고, 서비스는 `http://app:3000`으로 지정합니다.
3. `.env`에 `TUNNEL_TOKEN=복사한 토큰`, `APP_URL=https://listify.example.com`, `CLIENT_IP_HEADER=cf-connecting-ip`를 적습니다.
4. `docker compose --profile tunnel up -d`

주소가 임시로 발급되는 "Quick Tunnel"(`trycloudflare.com`)은 실시간 갱신에 쓰는 연결 방식을 지원하지 않으므로 쓰지 마세요.

### 방법 B. NAS의 리버스 프록시

NAS에 이미 HTTPS 리버스 프록시(Synology 로그인 포털, Nginx Proxy Manager, Caddy, Traefik)가 있다면 `http://NAS주소:3000`으로 넘기면 됩니다. 두 가지만 확인하세요.

- 응답 버퍼링을 끄거나 그대로 두세요. 앱이 `X-Accel-Buffering: no`를 보내므로 nginx 계열은 따로 설정하지 않아도 됩니다.
- 대기 시간 제한이 60초보다 짧으면 실시간 갱신이 자주 끊겼다 붙습니다. 끊겨도 자동으로 다시 연결하고 놓친 변경을 받아옵니다.

### 방법 C. Tailscale Funnel

NAS에 Tailscale이 있고 도메인이 없을 때 씁니다. `https://NAS이름.테일넷이름.ts.net` 주소가 생기고 Tailscale이 없는 사람도 열 수 있습니다.

1. Tailscale 관리 화면에서 MagicDNS와 HTTPS 인증서를 켭니다.
2. `.env`에 `APP_URL=https://NAS이름.테일넷이름.ts.net`, `LISTIFY_BIND=127.0.0.1`을 적고 `docker compose up -d`를 다시 실행합니다. `CLIENT_IP_HEADER`는 기본값(`x-forwarded-for`) 그대로 둡니다.
3. NAS에서 `sudo tailscale funnel --bg 3000`을 실행하고, 처음이면 화면에 나오는 링크에서 Funnel을 승인합니다.

끄려면 `sudo tailscale funnel --https=443 off`를 실행합니다. `funnel reset`은 이 NAS의 다른 Funnel 주소까지 끕니다. Tailscale 안에서만 쓰려면 `funnel` 대신 `serve`를 씁니다.

### 인터넷에 공개한 뒤

- 계정을 만든 뒤 `SIGNUP=closed`로 바꿉니다. 초대 링크로 가입 없이 참여하는 것은 계속 됩니다.
- `LISTIFY_BIND=127.0.0.1`로 두면 터널이나 프록시를 거치지 않고는 앱에 닿을 수 없습니다. 접속자 IP 헤더를 꾸며 요청 제한을 피하는 것도 막습니다.
- 계정 비밀번호는 다른 곳에서 쓰지 않는 긴 것으로 정합니다. 같은 계정으로 15분에 20번, 같은 주소에서 1분에 10번을 넘는 로그인 시도는 거절되고, 실패한 시도는 `docker compose logs app`에 `login failed from 주소`로 남습니다.
- 초대 링크는 가진 사람 누구나 참여할 수 있으므로 비밀번호처럼 다룹니다. 잘못 퍼졌으면 모임 탭에서 링크를 새로 만들고, 모르는 참여자는 제외합니다.
- Tailscale, DSM, Docker 이미지를 최신으로 유지합니다. 앱 컨테이너는 관리자 권한 없이 읽기 전용으로 실행되고 NAS의 다른 폴더를 볼 수 없지만, 그것이 업데이트를 대신하지는 않습니다.

## 앱으로 설치하기

`https` 주소로 열면 휴대폰 홈 화면이나 컴퓨터에 앱으로 설치할 수 있습니다. 첫 화면 아래나 모임 탭의 "앱으로 설치"를 누르세요. 브라우저는 `http://NAS주소:3000` 같은 `http` 주소에서는 설치를 허용하지 않습니다.

아이폰은 설치한 앱과 Safari의 로그인을 따로 보관하므로, 설치한 뒤 앱에서 한 번 더 로그인하거나 이어 쓰기 링크를 붙여넣어야 합니다.

## 업데이트

```bash
cd /volume1/docker/listify
git pull
cd deploy
docker compose up -d --build
```

## 백업과 복원

`backup` 컨테이너가 시작할 때 한 번, 그 뒤로 24시간마다 `DATA_DIR/backups/listify-날짜_시각.dump`를 만들고 14일이 지난 파일을 지웁니다(`BACKUP_KEEP_DAYS`). NAS가 고장 나면 이 폴더도 함께 사라지니, NAS의 백업 기능(Hyper Backup 등)으로 이 폴더를 다른 곳에 복사해 두세요.

복원은 앱을 멈추고 덤프를 다시 넣습니다.

```bash
docker compose stop app
docker compose exec -T db pg_restore --clean --if-exists -U listify -d listify < data/backups/listify-2027-01-05_0300.dump
docker compose start app
```

## 비밀번호를 잊었을 때

Listify는 메일을 보내지 않으므로, NAS를 관리하는 사람이 재설정 링크를 만들어 전달합니다. 링크는 한 시간 안에 한 번만 쓸 수 있습니다.

```bash
cd /volume1/docker/listify/deploy
./reset-password.sh someone@example.com
```

구버전 `docker-compose`만 있는 NAS에서는 `COMPOSE="sudo docker-compose" ./reset-password.sh someone@example.com`으로 실행합니다.

## 알아 둘 점

- 앱 컨테이너는 하나만 실행하세요. 실시간 갱신이 프로세스 안에서 전달되므로, 두 개를 띄우면 서로의 변경을 바로 보지 못합니다. 여러 사람이 쓰는 데에는 하나로 충분합니다.
- 앱 컨테이너는 관리자 권한 없이, 읽기 전용 파일 시스템으로 실행됩니다. 데이터는 모두 데이터베이스에 있습니다.
- AI 초안 기능을 켜면 사용자가 입력한 설명과 모임 이름, 날짜, 인원수가 Anthropic API로 전송됩니다. 기본 모델(Claude Opus 5.6)은 30일 데이터 보관이 필요한 모델입니다.

## 문제가 생기면

| 증상                                   | 확인할 것                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `app`이 계속 재시작됨                  | `docker compose logs app`. 대부분 `.env`의 값이 비었거나 `BETTER_AUTH_SECRET`이 32자보다 짧은 경우입니다. |
| 로그인이나 저장이 거부됨               | `APP_URL`이 브라우저 주소창의 주소(`http`/`https`, 포트 포함)와 같은지 확인합니다.                        |
| 다른 사람의 변경이 새로고침해야 보임   | 프록시가 응답을 버퍼링하고 있습니다. 방법 B의 두 항목을 확인합니다.                                       |
| 여러 사람이 한꺼번에 "요청이 많습니다" | 프록시 뒤에서 모두가 같은 IP로 보이는 경우입니다. `CLIENT_IP_HEADER`를 프록시에 맞게 설정합니다.          |
