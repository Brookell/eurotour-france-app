# Been There 🌍✈️

<p align="center">
  <a href="#中文">中文</a> ·
  <a href="#english">English</a>
</p>

<p align="center"><b>交换生的欧洲周末，从这里起飞。</b><br/>
<i>Where exchange students swap their best European weekends.</i></p>

<p align="center">👉 <a href="https://eurotour.brookell.workers.dev">eurotour.brookell.workers.dev</a></p>

---

<a id="中文"></a>

## 这是什么？

交换过半，你的相册里有布拉格的日落，室友的手机里存着里斯本的蛋挞店，隔壁楼的同学刚从冰岛回来，讲了一晚上黑沙滩。

这些经验本来散落在一堆聊天记录里，过两个月就找不到了。**Been There 把它们收集起来，变成下一个同学的周末攻略。**

它不是又一本「欧洲必去 100 景点」，更像交换生在宿舍走廊里聊的那种话：

> 「斗兽场一定要在官网抢票，现场根本买不到。」
> 「查理大桥早上七点去，桥上几乎没人。」

手机浏览器打开就能用，不用注册。第一次打开会提示「添加到主屏幕」，之后就像一个普通 App。

## 能干嘛？

### 🏠 首页
- **你好，xxx**，下面是搜索框，可以搜地点、城市和国家。
- **为你推荐**：按你选的「想去的国家」推荐地点，大图轮播。
- **按国家探索**：点国旗进入这个国家的专属页面。
- **趣味合集**：怪东西合集、成人合集、阴森合集，以及同学自己建的合集。
- 右上角的 📣 是**最新更新**，有新功能时会亮小红点。

### 💬 动态
- 所有人**最新分享的地点和最新评论**混在一起，按时间排列。
- 右上角三个图标：🔄 刷新、🔔 **和你有关**、➕ 分享。
- 有人评论了你分享的地点、或者回复了你的评论，铃铛和底部「动态」上都会出现小红点。

### 📍 地点页
- 介绍、地址（一键打开 Google 地图）、同学评分（以前的评论带星级）。
- **评论**：直接在输入框里写，不限字数，可以带一张照片。可以选「不发动态」，这样只显示在这个地点下面。
- **回复**：每条评论都能回复。
- 打卡 📍 和收藏 ❤️ 按钮在大图右上角。
- 自己分享的地点可以**编辑**和**删除**，别人分享的不行。

### ✍️ 分享一个地点
- 国家、城市、名字、分类（选「其他」可以自己写类别）、你的评价，再加一张照片（必填）。
- 照片会放进一个正方形的框里，拖动照片选好要展示的部分；点已经选好的照片可以换一张。
- 输入地点名称时，如果 Been There 里已经有名字很像的地点，会提示你直接去那里写评论。
- 可以选**公开**（所有人可见）或**仅自己可见**（只存在你的手机里）。
- 可以**加入合集**，没有合适的就新建一个。

### 🗺️ 旅途
- **我的欧洲地图**：去过的国家点一下就按国旗颜色亮起来。
- **记录一段旅途**：国家、城市、月份、去过的地方、打分和评价，只有你自己看得到。

### ❤️ 收藏
- 只分两种：**想去**和**去过**，按国家和城市分组。
- 可以生成 Google 地图路线，或者导出成表格。

### 🙋 我的
- 头像、昵称、交换学校和城市。换头像后，你以前的分享上的头像也会一起更新。
- **荣誉称号**：16 枚勋章。
- 意见反馈、隐私说明（图片来源也在这里）。
- 最底下灰色小字的「**其他**」里放着只给特定用户用的工具，目前有「认领分享」。

### 🌏 其他
- **中英双语**，一键切换，地名也会跟着变。
- 每个地方都显示**原名 + 中文名**，比如 Sagrada Família / 圣家堂。

## 一些数字

| | |
|---|---|
| 🇪🇺 国家 | **35 个**：29 个申根国家 + 英国 + 摩纳哥、圣马力诺、梵蒂冈 + 爱尔兰、土耳其 |
| 📍 内置地点 | **500 多个**，大部分国家至少 15 个（梵蒂冈、圣马力诺这种迷你国家少一些），几乎都配了 Wikimedia 上逐张看过的照片 |
| 🧭 旅途预设景点 | **200 多个** |
| 🏅 勋章 | **16 枚** |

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
  api/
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

有想法？欢迎开 issue 或者直接提 PR。祝你这学期去的国家比上的课还多 🎒

---

<a id="english"></a>

## English

**Been There is where exchange students swap their best European weekends.**

Halfway through an exchange, everyone has stories: a sunset in Prague, a pastel de nata spot in Lisbon, a black sand beach in Iceland. They usually get lost in group chats. Been There turns them into the next student's weekend plan. It runs in the phone's browser with no sign-up, and suggests adding it to the home screen on first launch.

Live at **[eurotour.brookell.workers.dev](https://eurotour.brookell.workers.dev)**.

### What you can do

- **Home**: a greeting and search bar, picks from the countries you want to visit, browsing by country, fun collections (Weird & wonderful, Grown-ups only, Spooky Europe, plus ones students make), and a *What's new* button.
- **Feed**: everyone's newest shares and reviews in one list, with refresh, a *For you* bell (someone reviewed your place or replied to you) and a share button. Unread notices put a red dot on the Feed tab.
- **Place pages**: write a review of any length right on the page, add a photo, choose whether it also goes to the Feed, and reply to other reviews. Your own shares can be edited or deleted.
- **Share a place**: public or just for you, with a required photo (drag it inside a square frame; tap it to swap), a custom category, and a collection (or a new one). If the name matches a place that's already there, the form suggests reviewing that one instead.
- **Trips**: light up the countries you've been to on a map and keep a private trip journal.
- **Saved**: *want to go* and *been there*, grouped by country, with Google Maps routes and spreadsheet export.
- **Profile**: avatar (it updates on your past shares too), 16 medals, feedback, a privacy note, and a quiet *More* page with a claim tool for older shares.
- **Bilingual**: Chinese and English, with place names shown in the original plus Chinese.

### By the numbers

35 countries · 500+ built-in places (at least 15 in most countries, fewer in the micro-states), nearly all with hand-checked Wikimedia photos · 200+ quick-pick sights for trips · 16 medals.

### Run it locally

Requires Node.js 22.13+.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The local D1 database creates its tables on the first request. Load the demo data with `sqlite3` and `scripts/seed-demo.sql` (see above). The demo users are fictional, so keep them out of the live database.

### Deploy

It runs on Cloudflare Workers + D1 (Worker `eurotour`, database `eurotour-db`, config in `deploy/wrangler.production.json`). If `drizzle/` has a new migration, run `npm run db:migrate:prod` **first**, then `npm run deploy`.

### Daily numbers

The private stats page lives at `/stats#key=…`. Its key is the `STATS_KEY` Cloudflare secret, set with `npx wrangler secret put STATS_KEY --name eurotour`. `npm run stats` prints a summary in the terminal.

### Editing content

Built-in places live in `content/new-places.csv` and their photos in `content/place-photos.csv`; both open in any spreadsheet app. `npm run photos:review` builds a local page for checking every photo. Collections and *What's new* entries are lists in `app/page.tsx` (`collections`, `appUpdates`).

### Where data lives

Public shares, reviews and replies are stored on the server (Cloudflare D1). Everything personal (name, avatar, saved places, check-ins, trips, private places) stays in your browser. The server also keeps daily visit counts and the name and city entered at setup, which only the stats page shows. There are no accounts: an edit key, given only to the phone that posted, decides who can edit a share, and the server stores only its hash. IPs are kept as hashes for rate limiting. Anything reported by three different people is hidden.

### Stack

React 19 · Vinext (Next-style on Vite) · Tailwind CSS 4 · Cloudflare Workers + D1 · Drizzle ORM · TypeScript

### Still to do

System push notifications · real accounts · a small admin page for reports · reporting student-made collection names · data export.

Have fun out there. May you visit more countries than you attend lectures. 🎒
