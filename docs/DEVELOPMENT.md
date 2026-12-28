# Been There 开发和运营说明

给维护这个项目的人看的。怎么使用 App 请看 [README](../README.md)。

## 本地跑起来

需要 **Node.js 22.13 或更高版本**。

```bash
npm install
```

```bash
npm run dev
```

打开 http://localhost:3000 。本地数据库（Cloudflare D1 的本地版）在第一次访问时会自动建表。

### 想看看「有人用过」的样子？

先把 dev server 打开访问一次，再导入示例数据：

```bash
DB=$(ls .wrangler/state/v3/d1/*/*.sqlite | grep -v metadata) && sqlite3 "$DB" < scripts/seed-demo.sql
```

> ⚠️ 示例里的 Leo、Mia、Jason、Chloe、Emma 都是**虚构用户**，只用来本地演示，**千万别导入线上数据库**。

### 检查和测试

```bash
npm run lint
```

```bash
npm test
```

## 上线 🚀

线上用的是 Cloudflare Workers + D1：Worker 叫 `eurotour`，数据库叫 `eurotour-db`，配置在 `deploy/wrangler.production.json`。新电脑上先运行 `npx wrangler login`。

如果这次改动在 `drizzle/` 里加了新的 `.sql` 迁移文件，**先**更新线上数据库：

```bash
npm run db:migrate:prod
```

然后部署：

```bash
npm run deploy
```

> 顺序很重要：先迁移再部署。不然新代码会去读还不存在的字段。

## 每天看数据 📊

线上有一个只有你能看的数据页：`https://eurotour.brookell.workers.dev/stats#key=你的密钥`。里面有每天的新用户（包括名字和交换城市）、访客、最新分享、评论和举报。

- 密钥存在 Cloudflare 的 Secret `STATS_KEY` 里。想换一个：

  ```bash
  npx wrangler secret put STATS_KEY --name eurotour
  ```

- 本地的数据页密钥在 `.dev.vars`（不会提交）。
- 也可以在终端里看：`npm run stats`。

## 想改内容？

不用懂代码也能改的部分：

| 想改什么 | 去哪儿改 |
|---|---|
| 内置地点（名字、介绍、小贴士） | `content/new-places.csv`，用 Excel / Numbers 打开，一行一个地点，中英文并排 |
| 地点照片 | `content/place-photos.csv`，换 `photo_url` 就行，说明见 `content/README.md` |
| 用了新图标之后更新字体 | `npm run fonts`。字体只含用到的图标，忘了跑的话 `npm test` 会提醒 |
| 一眼检查所有照片 | `npm run photos:review`，会生成一个只在本地看的 `photo-review.html` |
| 用自己拍的照片 | 放进 `public/places/`，表格里填 `/places/文件名.jpg` |
| 趣味合集里有哪些地点 | `app/page.tsx` 里搜 `const collections` |
| 「最新更新」里的内容 | `app/page.tsx` 里搜 `const appUpdates`，在最上面加一条，所有人就会看到小红点 |
| 旅途记录里的预设景点 | `app/popular-places.ts` |
| 城市中英文名 | `app/cities.ts` |

内置地点的介绍**不写具体票价和开放时间**，因为这些经常变。

## 数据放在哪？

| 内容 | 存在哪 | 谁能看到 |
|---|---|---|
| 公开分享的地点（含照片）、评论、回复 | 服务器（Cloudflare D1） | 所有人 |
| 名字、头像、收藏、打卡、去过的国家、旅途、私密地点 | 你自己的浏览器 | 只有你 |
| 每日访问次数、完成设置时填的名字和城市 | 服务器 | 只有数据页的主人 |

- **没有账号系统**。「谁能编辑哪条分享」靠的是**编辑钥匙**：发布时服务器生成一把钥匙，只交给发布的那台手机，数据库里只存它的哈希值。
- 服务器只存 IP 的哈希值，用来防刷，不存原始 IP。
- 分享、评论和回复都有「举报」按钮，**被 3 个不同的人举报后会自动隐藏**。

## 运营小工具 🧰

### 处理举报和反馈

举报和反馈都在 `reports` 表里，`target_type` 是 `spot`、`review`、`reply` 或 `app`（`app` 是意见反馈）。数据页上就能看到最新的。误伤的话，把对应 `spots`、`reviews` 或 `review_replies` 那条的 `hidden` 改回 `0`：

```bash
npx wrangler d1 execute eurotour-db --remote --config deploy/wrangler.production.json --command "update reviews set hidden = 0 where id = 123"
```

### 认领链接

编辑钥匙是后来才加的，更早发布的分享没有钥匙，作者也就没法编辑。解决办法是给这条分享生成一把新钥匙，把**认领链接**私下发给作者：

```text
https://eurotour.brookell.workers.dev/#claim=spot-<编号>.<钥匙>
```

作者用当初发布时的浏览器打开这个链接，或者在「我的 → 其他 → 认领分享」里粘贴，就能编辑这条分享了。生成钥匙并写入数据库：

```bash
KEY=$(python3 -c "import secrets; print(secrets.token_urlsafe(24))") && HASH=$(printf '%s' "$KEY" | shasum -a 256 | cut -d' ' -f1) && npx wrangler d1 execute eurotour-db --remote --config deploy/wrangler.production.json --command "update spots set edit_key_hash = '$HASH' where id = <编号>" && echo "https://eurotour.brookell.workers.dev/#claim=spot-<编号>.$KEY"
```

> 拿到链接的人就能编辑和删除这条分享，只发给作者本人。`claim-links.txt` 和 `stats-link.txt` 都在 `.gitignore` 里，不会被提交。

## 技术栈

React 19 · Vinext（Vite 上的 Next 风格框架）· Tailwind CSS 4 · Cloudflare Workers + D1 · Drizzle ORM · TypeScript

```text
app/
  page.tsx              整个 App 的界面
  stats/                私人数据页
  sharing.ts            国家、分类、合集、长度上限等共用定义
  examples.ts           内置地点（第一批）
  more-places.ts        从 content/new-places.csv 读取更多地点
  place-images.ts       从 content/place-photos.csv 读取照片
  popular-places.ts     旅途记录用的预设景点
  cities.ts             城市中英文对照
  europe-map.ts         欧洲地图的国界路径
  local-data.ts         存在手机里的数据，都从这里读写
  backup.ts             自动备份：加密、保存、找回
  fonts/                自带的图标和文字字体（`npm run fonts` 生成）
  api/
    backup/             自动备份：只存手机上加密好的内容，不存找回码
    spots/              分享地点：发布、编辑、删除
    spot-photo/         分享地点的照片
    spot-avatar/        分享者头像
    reviews/            评论（含最新评论列表）
    review-photo/       评论里的照片
    review-replies/     回复评论
    notifications/      「和你有关」
    reports/            举报和意见反馈
    events/             匿名使用统计
    stats/              数据页的数据（需要密钥）
content/                可以直接编辑的地点表和照片表
db/                     数据库表结构和工具
drizzle/                数据库迁移文件
scripts/                数据统计、照片检查、本地演示数据
```

## 还在路上 🚧

- [ ] 手机系统推送（App 关着也能收到通知）
- [ ] 换手机也不丢数据的账号（比如邮箱登录）
- [ ] 简单的管理后台（现在处理举报要跑 SQL）
- [ ] 举报同学自建的合集名字
- [ ] 导出自己的数据
