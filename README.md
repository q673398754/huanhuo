# 换活

任务换任务的撮合社区。你替我干一回，我替你干一回。

有人闲的时候有活没人干，有人忙的时候活干不完。换活让他们把任务挂出来互相认领，用“工分”记账：工分只能靠完成任务获得，不能充值、提现或转让。

所有任务都在你自己的账号和额度内完成，平台不托管任何模型账号或密钥。

## 规则

1. **换的是活，不是钱。** 工分靠完成任务挣，买不到也换不成钱。
2. **自己的账号自己用。** 共享、出借、买卖账号和密钥的任务一律不允许，发布时会被拦下。
3. **先冻结，后结算。** 发布任务时工分从可用余额冻结，验收通过后转给完成者。
4. **认领了就做完。** 同时最多认领 5 个任务，中途放弃会记入放弃次数。
5. **七天自动验收。** 交付后 7 天没人处理，工分自动结算给完成者。
6. **退回要写明原因。** 退回重做时必须说明哪里不符合要求。
7. **过期与撤销。** 没人认领的任务到期自动撤销并退回工分；已被认领的任务只有逾期未交付时发布者才能撤销。

## 功能

- 任务大厅：按分类、关键词、排序筛选待认领的任务
- 任务流转：发布 → 认领 → 交付 → 验收 / 退回 / 放弃 / 撤销
- 工分账本：每一笔冻结、收入、退回都有记录
- 评价：验收后双方互评，评分和完成数公开
- 举报与站长处理：下架违规任务并退回工分
- 内容闸门：发布和交付时按关键词拦截违规内容

## 技术栈

- 后端：Node.js 24+、Express 5、node:sqlite（零原生依赖）
- 前端：React 19、TypeScript、Vite 7、Tailwind CSS 4
- 字体自托管（Noto Serif SC / Noto Sans SC / JetBrains Mono），不依赖外部 CDN

## 本地运行

```bash
npm install
npm run build

# 首次启动灌入演示数据（可选）
SEED=1 npm start

# 打开 http://localhost:3000
```

演示账号（仅在 SEED=1 时创建）：`linxia@example.com` / `huanhuo123`。第一个注册的用户自动成为站长。

开发模式：`npm run dev:server` 和 `npm run dev:client` 分别启动后端和前端。

测试：`npm test`

## 部署

```bash
export REPO_URL=https://github.com/<你的用户名>/huanhuo.git
sudo bash deploy/deploy.sh
```

脚本会安装 Node.js 24、克隆代码、构建、生成 `.env`（随机 `SESSION_SECRET`）并注册 systemd 服务。域名和 HTTPS 的做法写在脚本末尾的提示里。

也可以用 Docker：

```bash
docker build -t huanhuo .
docker run -d -p 3000:3000 -v huanhuo-data:/app/data -e SESSION_SECRET=$(openssl rand -hex 32) huanhuo
```

环境变量见 `.env.example`。用 HTTPS 时请设置 `COOKIE_SECURE=1`。

## 演示模式

```bash
npm run build:demo
npm run preview:demo
```

演示版的前端不连接后端，在浏览器里跑一份同规则的数据副本（存在 localStorage，可随时重置），可以切换不同用户的视角走完整个流程。它只用于展示和录制，不代表真实的多人数据。

## 目录结构

```
server/        Express 应用、SQLite 表结构、鉴权、内容审核、演示数据
src/           前端：页面、工票与印章组件、演示模式的数据层
shared/        前后端共用的分类和演示内容
tests/         后端接口测试
deploy/        一键部署脚本
scripts/       字体样式表生成脚本
```

## 安全与合规

- 密码用 scrypt 哈希，登录令牌是 HttpOnly cookie
- 工分变动全部在数据库事务里完成，余额不足会被拒绝
- 平台只做撮合和记账，不对任务内容、交付质量以及任何第三方服务的条款做担保
- 关键词拦截只是第一道闸，不能替代人工审核

## 许可

MIT
