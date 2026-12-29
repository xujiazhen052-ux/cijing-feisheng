# 词境飞升 · 雅思听读国风闯关与听写

在线体验：https://xujiazhen052-ux.github.io/cijing-feisheng/

一款面向雅思听力与阅读备考的纯前端国风训练工具：内置精编剑雅真题题库（7 大题型全覆盖 + 三段式定位/同义替换/避坑精讲）、1,616 高频核心词语音听写、间隔重复错题本与七维能力 Elo 诊断报告。

## 核心入口

- **自由选题直练**：点选听力填空、听力干扰、听力地图、阅读 T/F/NG、同义替换、段落主旨、摘要填空共 7 类题型，1 秒直接做题。
- **5 关快节奏闯关**：听读试炼 → 错题复仇 → 灵泉休整 → 首领战，约 5 分钟打完一局；战斗中途保留敌方残血并锁定当前节点，防止撤退重置刷修为或 0 血复活。
- **1616 核心词语音听写**：按需懒加载词库，播报语音拼写，拼错闪现提示一次直至拼对才进入下一词，快捷键使用 `Alt+R` / `F2` 与 `Alt+S`，不劫持 `Tab` 键盘焦点。

## 安全、隐私与双后端等价校验（可审计）

本仓库完整公开前端 CSP 策略与两套云端数据采集后端定义（安全模型完全等价），便于导师与第三方审计核查：

- **前端安全基线**：Strict CSP（`script-src 'self'`、`object-src 'none'`、`base-uri 'self'`），旧版 `localStorage` 明文 API Key 自动迁移至 `sessionStorage` 并清除，旧版 4 位低熵参与者编号自动迁移至 10 位 50 bit 编号，同意遥测前绝不追溯上传历史队列，Markdown 与 CSV 导出分别转义原始 HTML 与中和公式注入。
- **Supabase 数据库表结构与安全 RPC**：[`supabase/schema.sql`](./supabase/schema.sql)
  - 仅在用户主动点击「同意匿名统计」后才上传；**绝不上传作答原文或任何第三方 API Key**。
  - 匿名参与者编号为 10 位 Base32（50 bit 熵）并绑定 per-browser 随机令牌的 SHA-256 哈希，防止冒充他人编号、篡改他人错因标签或覆盖他人 `attempt_id`。
  - 服务端 `spire_record_attempt` RPC 强制执行：严格枚举白名单、服务端推导 `skill` / `target_sec` / `overtime`、单题 Elo 步幅（`≤ 40`）与对错方向钳位、时间戳窗口校验、`ON CONFLICT (attempt_id)` 归属幂等、30 次/分钟突发限流、2,000 条/人上限与 200 新用户/小时注册限流。
  - 提供 `spire_delete_participant_data` 自助清除 RPC，可在「错题与报告」一键清空云端记录并吊销编号。
- **Cloudflare Worker + D1 等价后端**：[`cloudflare/worker.js`](./cloudflare/worker.js) 与 [`cloudflare/schema.sql`](./cloudflare/schema.sql)
  - 与 Supabase 实施完全等价的安全控制：`spire_participants` 表 + Web Crypto SHA-256 `participant_token` 归属鉴权、`attempt_id` 归属冲突拦截（409）、200 新用户/小时 + 30 次/分钟 + 2,000 条/人限流、服务端推导与 Elo 步幅钳位。
  - 完整实现 `POST /api/telemetry/delete-participant` 自助清除端点（清洗字段、标记 `deleted_at` 并吊销 `revoked = 1`）。
  - 管理员导出严格校验 `X-Admin-Key` 请求头（禁止 URL 查询参数传密钥），CSV 自动中和公式注入，静态资源响应下发严格 `Content-Security-Policy`（含 `frame-ancestors 'self'`）。
