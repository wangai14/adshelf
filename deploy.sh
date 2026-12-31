#!/bin/sh
set -eu
cd "$(dirname "$0")"
docker compose version >/dev/null
umask 077
if [ ! -e .env ]; then
  pw=$(openssl rand -hex 24)
  (set -C; printf 'SHELF_PASSWORD=%s\n' "$pw" > .env)
fi
chmod 600 .env
docker compose up -d --build --wait
docker compose ps
echo 'AdShelf: 127.0.0.1:8920 | admin | 密码保存在服务器当前目录 .env，请在私有终端查看。'
