# AdShelf 1.3 Beta · 服务器快速部署

保留 Facebook 广告资料库专用解析。新增 Facebook 普通视频、Instagram、TikTok、YouTube、Pinterest、X、Vimeo、哔哩哔哩、抖音、小红书、微博和 Reddit 的公开单条视频链接识别。可混合粘贴、按平台筛选和批量打包。新增入口已做本地模拟测试，尚未逐站实测。请使用有权下载的视频详情页完整链接。

普通视频先缓存到服务器临时目录，再检测音画及清晰度。每条上限 250 MiB、30 分钟，无音轨会标注；普通视频可设最低实测短边，FB HD 仅按来源标签筛选。缓存约 30 分钟，最多 50 条，容量紧张时会提前暂停接收。建议小批量解析后及时下载。登录限制、地区及服务器网络均可能影响结果。

快速下载只显示本轮结果，解析成功的素材仍写入团队共享库。专业模式查看历史、筛选及导出。分享文案支持提取网址并去重；尝试展开部分官方短链，仅跟随同平台限定格式。临时网络失败自动重试一次，也可批量重试。进度表示服务器发送的数据，不代表浏览器已保存。队列在页面内运行，请保持页面打开。

顶部「存储管理」显示当前服务已缓存视频的体积、条数、处理状态及 SQLite 数据库占用（含封面），打开时每 10 秒刷新。上限 50 条或 1500 MiB。可清理过期或全部闲置缓存，预留下载和传输中的文件会跳过。仅清理当前实例的已完成缓存，不扫描旧进程目录；不影响历史、已保存的视频或数据库。与「清空共享库」不同。

从 0.5 更新：先按下文备份数据库，再依次执行 git fetch origin、git switch codex/multi-video 和 sh deploy.sh。

单一共享素材库，适合个人或可信团队。Linux 服务器需有 Docker Engine、Docker Compose v2（支持 --wait）、Git、OpenSSL。公开仓库可直接克隆。

```sh
git clone -b codex/multi-video https://github.com/wangai14/adshelf.git
cd adshelf
sh deploy.sh
```

首次运行自动生成 .env。用户名 admin；在自己的私密终端执行 cat .env 查看密码，不要分享、提交或截图。更新时使用 git pull --ff-only 和 sh deploy.sh，已有密码和 Docker 命名卷会保留。不要执行 docker compose down -v。排错：docker compose logs --tail=80 adshelf。

**访问**：仅绑定服务器回环端口 8920。远程体验可在自己电脑执行 ssh -N -L 18920:127.0.0.1:8920 用户名@服务器IP，保持终端开启，再打开 http://127.0.0.1:18920/ 。也可以在宿主机宝塔创建域名反向代理，开启 HTTPS，目标 http://127.0.0.1:8920 ，保留 Authorization 头，关闭 proxy_buffering 和缓存，超时 360 秒，请求上限 12 MB。若 1Panel 的反代运行于另一容器，127.0.0.1 指向该容器本身，需改用共享 Docker 网络，目标 http://adshelf:8920 。不要把仓库当作静态网站目录。

**备份**：数据库位于容器 /data/shelf.sqlite。停止服务后执行 docker compose cp adshelf:/data/shelf.sqlite ./backup.sqlite 再 docker compose start。备份包含共享文案和首帧。切换服务器需手工迁移，源码仓库不含你的本地数据。

**限制**：主解析使用 yt-dlp，浏览器备用引擎要求宿主机允许 Chromium 沙箱。若容器环境限制沙箱，使用下方原生方案。不要用特权容器或关闭沙箱。Facebook 访问限制、链接过期等会影响解析，部署后请用真实广告测试。

---

## 原生安装（不使用 Docker）

仅供可信用户共享的单库服务。不是多租户网站。原版 0.3.1 独立保留；原浏览器历史不会自动迁移。将 Meta HD 导出的、含 Meta源地址 列的 CSV 导入，或粘贴编号重新解析。

## 安装（Debian / Ubuntu，普通非 root 用户）
1. 准备 Node.js 24、Python 3.11+、python3-venv 和系统 FFmpeg（ffmpeg 及 ffprobe 均加入 PATH）。解压后进入 server.js 所在目录，执行 npm ci
2. 执行 npx playwright-core install-deps chromium 安装系统依赖（需要管理员权限），以运行网站的普通用户执行 npx playwright-core install chromium 。Windows 使用系统 Chrome。不要关闭沙箱。
3. python3 -m venv .venv
4. .venv/bin/pip install yt-dlp==2026.12.12
5. export YTDLP_BIN="$PWD/.venv/bin/yt-dlp"
6. 配置 SHELF_PASSWORD 为随机长密码，用户名 admin。可用 read -rs SHELF_PASSWORD 然后 export SHELF_PASSWORD 。进程管理器需配置相同的环境变量。不要把密码写入源码或提交到 Git。
7. node server.js 。默认只监听 127.0.0.1:8920，PORT 可覆盖。Windows 已安装 yt-dlp、Chrome 和 FFmpeg 时，执行 npm ci 后在 PowerShell 设置 $env:YTDLP_BIN 为 yt-dlp.exe 绝对路径，执行 node server.js。
8. 宝塔/1Panel 设置 HTTPS 反向代理到 http://127.0.0.1:8920 ，开启访问控制、速率和并发限制，关闭缓存与 proxy_buffering，超时 360 秒，请求体限制 12 MB。不要直接公开项目文件夹。未设密码时仅可本机测试，不要反向代理到公网。

## 数据与限制
- 默认 shelf.sqlite，建议用 SHELF_DB 指向项目外的可写持久卷。停服后备份数据库。记录包含广告文案、编号、收藏、传输时间和首帧，所有访问者均可清空共享库。仅使用于可信私有环境。临时源 URL 保存在内存约 1 小时，重启后需重新获取。
- 解析同时进行 2 条，单轮最多 50 条，广告输入自动去重；停止排队保留正在进行的任务。先用 yt-dlp，再尝试公开网页。被限制、下架、签名过期时可能失败，点更新/重试。仅处理有权保存的公开素材。
- 以视频 URL 路径分组，不是画面相似度或文件哈希。展示复用数取实际已采集编号数与 CSV 报告值中的较大者，不代表全平台总量。CSV 导出逐条广告展开，不含临时链接。界面载入最近 3000 个视频。
- 解析后以最多 2 个检测任务读取文件头附近的约 3 MB；若索引在尾部、解码器不支持或服务端限制，检测可能失败。首帧来自视频截取，不一定等于广告主设置的封面。点击播放可以补测尺寸。最低画质按短边判断，未测数据不进入阈值筛选。
- 单个 MP4，多个 ZIP，服务器转发，不转码。传输进度以浏览器下载栏为准。已传输仅表示服务端发送结束。超时、失效或网络中断请分批重试。已识别的无链接历史记录下载时按编号重新解析；路径变化时请重新选择新记录。
- 验证：node test.js、node resolver.test.js、node library.test.js、node flow.test.js。测试使用内存数据库，不会清空真实记录。
