#!/usr/bin/env bash
# Ubuntu 24.04 一键部署脚本：把「哈基米猫粮配料尺」注册成 systemd 常驻后台服务
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/ai-clue-topology}"
SERVICE_NAME="hajimi-catfood"
NODE_BIN="$(command -v node || true)"

if [ -z "$NODE_BIN" ]; then
  echo "未检测到 Node.js，正在安装 Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  NODE_BIN="$(command -v node)"
fi

echo "检测到 Node.js: $("$NODE_BIN" -v)"

if [ ! -f "$APP_DIR/server/server.js" ]; then
  echo "错误：在 $APP_DIR 未找到 server/server.js，请先 git clone 仓库到 $APP_DIR"
  exit 1
fi

if [ ! -f "$APP_DIR/.env" ]; then
  echo "未检测到 $APP_DIR/.env，已从 .env.example 复制一份模板，请先填入 VISION_API_KEY 再重跑本脚本！"
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"
  sed -i 's/^HOST=.*/HOST=0.0.0.0/' "$APP_DIR/.env"
  sed -i 's/^PORT=.*/PORT=8765/' "$APP_DIR/.env"
  chmod 600 "$APP_DIR/.env"
  exit 1
fi

chmod 600 "$APP_DIR/.env"

cat <<EOF | sudo tee "/etc/systemd/system/${SERVICE_NAME}.service" >/dev/null
[Unit]
Description=Hajimi Cat Food Analyzer Web Service
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
ExecStart=${NODE_BIN} ${APP_DIR}/server/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable "${SERVICE_NAME}"
sudo systemctl restart "${SERVICE_NAME}"
sudo systemctl status "${SERVICE_NAME}" --no-pager -l

echo ""
echo "部署完成！可用 curl http://127.0.0.1:\$(grep -E '^PORT=' ${APP_DIR}/.env | cut -d= -f2 || echo 8765)/health 检查服务状态。"
