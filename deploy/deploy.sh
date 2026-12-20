#!/usr/bin/env bash
# 换活一键部署脚本（Debian / Ubuntu）。在全新的服务器上以 root 或 sudo 用户运行：
#   bash deploy.sh
# 需要：Node.js 24+（脚本会装）、80/443 端口可用。域名和 HTTPS 可选，见文末提示。
set -euo pipefail

APP_DIR=/opt/huanhuo
PORT=${PORT:-3000}

echo "==> 安装 Node.js 24 与基础工具"
if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 24 ]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
apt-get install -y git curl

echo "==> 拉取代码到 $APP_DIR"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "${REPO_URL:?请先设置 REPO_URL，例如 export REPO_URL=https://github.com/你的用户名/huanhuo.git}" "$APP_DIR"
fi
cd "$APP_DIR"

echo "==> 安装依赖并构建"
npm ci
npm run build

echo "==> 写入环境变量"
if [ ! -f .env ]; then
  SECRET="$(openssl rand -hex 32 2>/dev/null || head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  {
    echo "SESSION_SECRET=$SECRET"
    echo "DB_PATH=$APP_DIR/data/huanhuo.db"
    echo "PORT=$PORT"
    echo "SEED=0"
  } > .env
  chmod 600 .env
  echo "    已生成 .env（SESSION_SECRET 为随机值）"
fi
mkdir -p data

echo "==> 注册 systemd 服务"
cat > /etc/systemd/system/huanhuo.service <<EOF
[Unit]
Description=HuanHuo (换活)
After=network.target

[Service]
Type=simple
WorkingDirectory=$APP_DIR
EnvironmentFile=$APP_DIR/.env
ExecStart=/usr/bin/node $APP_DIR/server/index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now huanhuo
systemctl status huanhuo --no-pager | head -n 12

echo
echo "换活已启动：http://<服务器公网IP>:$PORT"
echo "如果要用域名和 HTTPS：把域名 A 记录指向本机，然后执行"
echo "  apt-get install -y nginx certbot python3-certbot-nginx"
echo "  在 /etc/nginx/sites-enabled/default 里把 80 端口反代到 127.0.0.1:$PORT，再运行 certbot --nginx -d 你的域名"
echo "  并在 .env 里加 COOKIE_SECURE=1 后 systemctl restart huanhuo"
