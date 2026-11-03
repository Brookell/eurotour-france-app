# EuroTour 🌍✈️

<p align="center">
  <a href="#中文">中文</a> ·
  <a href="#english">English</a>
</p>

<p align="center"><b>交换生的欧洲周末，从这里起飞。</b><br/>
<i>Where exchange students swap their best European weekends.</i></p>

---

<a id="中文"></a>

## 这是什么？

交换过半，你的相册里有布拉格的日落，室友的手机里存着里斯本的蛋挞店，隔壁楼的同学刚从冰岛回来，讲了一晚上黑沙滩。

这些经验本来散落在一堆聊天记录里，过两个月就找不到了。**EuroTour 想把它们收集起来，变成下一个同学的周末攻略。**

它不是又一本「欧洲必去 100 景点」。它更像一群交换生在宿舍走廊里聊的那种话：

> 「斗兽场一定要在官网抢票，现场根本买不到。」
> 「查理大桥早上七点去，桥上几乎没人。」
> 「布达佩斯中央市场二楼的炸面饼，好吃但是有点油。」

## 能干嘛？

### 🏠 首页：今天想去哪儿？
- **你好，xxx**：打开就是你的名字，加一句「下个周末去哪儿？」
- **为你推荐**：按你选的「想去的国家」推荐地点，大图轮播，像翻旅行杂志。点顶上的国旗标签可以只看某一个国家。
- **按国家探索**：一排圆圆的国旗，点哪个就看哪个国家。
- **同学最新分享**：像刷朋友圈一样刷同学的攻略：谁写的、几小时前、原话是什么。

### ✍️ 分享 & 打分
- **分享一个地点**：国家、城市、名字、分类、一段攻略，再加个昵称，三十秒搞定。
- **四个维度打分**：每条点评打 4 项。「总体推荐」和「性价比」是必打的（学生党最关心花的钱值不值），另外两项看地方类型：景点打「景色 / 拍照」和「人少程度」，老城打「氛围」……不会让你给观景台的「食物」打分。
- 地点页会显示**每一项的平均分**，一眼看出这里是「景美但人挤」还是「冷门但宝藏」。

### 🗺️ 旅途：点亮你的欧洲
- **我的欧洲地图**：去过哪个国家就点一下，它会按国旗主色亮起来。法国蓝、德国红、意大利绿……攒满一整片的成就感，懂的都懂。鼠标放上去还能看到你在那里去过哪些城市。
- **你的旅行**：每个去过的国家一张国旗配色的卡片，点开是这个国家的专属页面：去过几个城市、写过几段旅途、打卡过哪些地方，还有接下来值得去的。
- **记录一段旅途**：国家、城市、月份、去过的地方（从 200 多个常见景点里挑，或者自己加），给这趟旅程打个分，写下你的评价。**只有你自己看得到。**

### 🔍 搜索 & 收藏
- 按 5 类筛选：**自然风光｜博物馆·美术馆｜地标古迹｜老城街区｜观景点**，再按国家筛。
- 收藏只分两种：**想去** 和 **去过**。简单，不纠结。

### 🏅 荣誉称号
16 枚勋章，从「启程者」到「北欧之光」「迷你国家猎人」「博物馆控」「完美一天」。「我的」页面只展示在路上的和最容易拿的，点「全部」看整本勋章册，最接近完成的那枚会单独提醒你。

### 🌏 其他小细节
- **中英双语**，一键切换。地名也会跟着变：中文模式显示「布拉格 · 捷克」，英文模式显示「Prague · Czechia」。
- 每个地方都显示**原名 + 中文名**，比如 Sagrada Família / 圣家堂，问路、搜地图都方便。
- 页面切换带动效，返回时回到你刚才看的位置。

## 一些数字

| | |
|---|---|
| 🇪🇺 国家 | **35 个**：全部 29 个申根国家 + 英国 + 摩纳哥、圣马力诺、梵蒂冈 + 爱尔兰、土耳其 |
| 📍 内置地点 | **189 个**，每个国家至少 3 个，每个都配了照片 |
| 🧭 旅途预设景点 | **227 个**，记录旅途时直接选 |
| ⭐ 评分维度 | **7 个**：总体、性价比、景色、食物、氛围、交通、人少程度 |
| 🏅 勋章 | **16 枚** |
| 🏙️ 交换城市 | **131 座**，覆盖 31 个国家 |

## 跑起来

需要 **Node.js 22.13 或更高版本**。

```bash
npm install
```

```bash
npm run dev
```

打开 http://localhost:3000 。本地数据库（Cloudflare D1 的本地版）在第一次访问时会自动建好表，不用手动操作。

### 想看看「有人用过」的样子？

`scripts/seed-demo.sql` 里有几条示例分享和点评。先把 dev server 打开访问一次（让它建好表），再运行：

```bash
DB=$(ls .wrangler/state/v3/d1/*/*.sqlite | grep -v metadata) && sqlite3 "$DB" < scripts/seed-demo.sql
```

> ⚠️ 这些示例里的 Leo、Mia、Jason、Chloe、Emma 都是**虚构用户**，只用来本地演示。**千万别导入正式数据库**，不然同学会以为这是真人写的。

### 常用命令

```bash
npm run lint
```

```bash
npm run build
```

## 上线 🚀

线上地址：**https://eurotour.brookell.workers.dev**（Cloudflare Workers + D1，数据库叫 `eurotour-db`，配置在 `deploy/wrangler.production.json`）。

改完代码想更新线上版本：

```bash
npm run deploy
```

如果这次加了新的数据库迁移（`drizzle/` 里多了 `.sql` 文件），**先**执行：

```bash
npm run db:migrate:prod
```

想看有多少人在用：

```bash
npm run stats
```

会打印最近 14 天每天的访客和新用户、累计数据，以及新用户最多的交换城市。访客按「每个浏览器每天一次」计，不用 cookie、不记名字（见 `scripts/stats.sql` 和 `/api/events`）。

第一次在新电脑上操作要先 `npx wrangler login`。本地开发用的是另一个本地数据库，演示数据不会跑到线上。

## 想改内容？

不用懂代码也能改的部分：

| 想改什么 | 去哪儿改 |
|---|---|
| 地点照片 | `content/place-photos.csv`（Excel / Numbers 直接打开，换 `photo_url` 就行，说明见 `content/README.md`） |
| 用自己拍的照片 | 放进 `public/places/`，表格里填 `/places/文件名.jpg` |
| 地点介绍和小贴士 | `app/examples.ts`（法国的原始地点在 `app/page.tsx`） |
| 旅途记录里的预设景点 | `app/popular-places.ts` |
| 城市中英文名 | `app/cities.ts` |

内置地点的介绍是按常识写的，**不写具体票价和开放时间**（这些经常变），规定最近有变化的地方会提醒「去之前先确认」。上线前建议找几个同学一起核对一遍。

## 数据放在哪？

| 内容 | 存在哪 | 谁能看到 |
|---|---|---|
| 分享的地点、点评 | 服务器（Cloudflare D1） | 所有人 |
| 名字、头像、收藏、打卡、去过的国家、旅途记录 | 你自己的浏览器 | 只有你 |
| 匿名使用统计：每日访问、完成设置的人数和所选城市 | 服务器（Cloudflare D1） | 只有管理者 |

- 目前**没有账号系统**，分享时用昵称。「退出登录」会清空这台设备上的个人资料，但已经发布的分享和点评会保留。
- 服务器只存 IP 的哈希值，用来防刷（每小时最多发 5 个地点、20 条点评），不存原始 IP。
- 每个同学分享的地点和每条点评都有「举报」按钮。**同一条内容被 3 个不同的人举报后会自动隐藏**，等你来看。
- 「我的」页面有「意见反馈」和「隐私说明」，引导页第一步也能点开隐私说明。

### 处理举报和反馈

举报和反馈都存在 `reports` 表里（`target_type` 是 `spot`、`review` 或 `app`，`app` 就是意见反馈）。本地看：

```bash
DB=$(ls .wrangler/state/v3/d1/*/*.sqlite | grep -v metadata) && sqlite3 "$DB" "select * from reports order by id desc limit 20;"
```

线上数据库用 `wrangler d1 execute <数据库名> --remote --command "..."` 跑同样的 SQL。看过后觉得被误伤的，把 `spots` 或 `reviews` 表里对应那条的 `hidden` 改回 `0` 就能恢复。

## 技术栈

React 19 · Vinext（Vite 上的 Next 风格框架）· Tailwind CSS 4 · Cloudflare Workers + D1 · Drizzle ORM · TypeScript

地图用的是公开的 Natural Earth 国界数据，国旗是手画的 SVG，都没有引入额外的库。

```text
app/
  page.tsx            整个 App 的界面
  sharing.ts          国家、分类、评分维度等共用定义
  examples.ts         内置地点（文字 + 中文名）
  place-images.ts     从 CSV 读取地点照片
  popular-places.ts   旅途记录用的预设景点
  cities.ts           城市中英文对照
  europe-map.ts       欧洲地图的国界路径
  api/spots/          分享地点的接口
  api/reviews/        点评的接口
content/
  place-photos.csv    地点照片表（可以直接编辑）
db/                   数据库表结构和工具
drizzle/              数据库迁移文件
scripts/
  seed-demo.sql       本地演示数据（虚构用户）
```

## 还在路上 🚧

- [ ] 部署上线，拿到一个能发给同学的链接
- [ ] 分享时上传自己拍的照片
- [ ] 简单的管理后台（现在处理举报要跑 SQL）
- [ ] 换手机也不丢数据的账号（比如邮箱登录）
- [ ] 导出自己的数据
- [ ] 内置地点信息人工核对

有想法？欢迎开 issue 或者直接提 PR。祝你这学期去的国家比上的课还多 🎒

---

<a id="english"></a>

## English

**EuroTour is where exchange students swap their best European weekends.**

Halfway through an exchange, everyone has stories: a sunset in Prague, a pastel de nata spot in Lisbon, a black sand beach in Iceland. They usually get lost in group chats. EuroTour turns them into the next student's weekend plan.

### What you can do

- **Home**: a personal greeting, a big-photo carousel of places in the countries you want to explore, a flag strip to browse by country, and a feed of the latest student shares.
- **Share & rate**: post a place in about thirty seconds. Every review rates four things: *overall* and *value for money* always, plus two that fit the place (no rating the food at a viewpoint). Place pages show the average for each.
- **Light up your map**: tap the countries you've been to and they glow in their flag colours. Each country gets a card that opens into its own page with your cities, trips, check-ins and what's still worth seeing.
- **Trip journal**: log a trip with places (pick from 200+ well-known sights or add your own), a rating and your review. Private to you.
- **Search & save**: five categories (nature, museums & galleries, landmarks, old towns, viewpoints), a country filter, and two simple lists: *want to go* and *been there*.
- **Medals**: sixteen titles with progress rings, from *Border Hopper* to *Northern Lights* and *Tiny Nation Hunter*.
- **Report & feedback**: every shared place and review can be reported; three reports from different people hide it until you check. Feedback and a plain-language privacy note live on the profile.
- **Bilingual**: switch between Chinese and English anytime; place names show the original plus the Chinese name.

### By the numbers

35 countries (all 29 Schengen countries, the UK, Monaco, San Marino, Vatican City, Ireland and Türkiye) · 189 built-in places with photos · 227 quick-pick sights · 7 rating aspects · 16 medals · 131 exchange cities.

### Run it

Requires Node.js 22.13+.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The local D1 database creates its tables on the first request.

To see the app with some activity, open it once and then load the demo data:

```bash
DB=$(ls .wrangler/state/v3/d1/*/*.sqlite | grep -v metadata) && sqlite3 "$DB" < scripts/seed-demo.sql
```

> ⚠️ The demo users (Leo, Mia, Jason, Chloe, Emma) are fictional. Keep them out of any real database.

### Editing content

- **Photos**: `content/place-photos.csv` (open in any spreadsheet app; see `content/README.md`). Your own photos go in `public/places/`.
- **Place text**: `app/examples.ts`.
- **Trip quick-picks**: `app/popular-places.ts`.
- **City names**: `app/cities.ts`.

Built-in descriptions avoid exact prices and opening hours, which change often. Please double-check them before launch.

### Where data lives

Shared places and reviews are stored on the server (Cloudflare D1) and are public. Your name, avatar, saved places, check-ins, visited countries and trips stay in your own browser. There are no accounts yet. The server stores a hash of the IP address for rate limiting, never the raw IP.

### Stack

React 19 · Vinext (Next-style on Vite) · Tailwind CSS 4 · Cloudflare Workers + D1 · Drizzle ORM · TypeScript

### Still to do

Deploy it · photo uploads for shares · a small admin page for reports (it's SQL for now) · real accounts · data export · a human check of the built-in place info.

Have fun out there. May you visit more countries than you attend lectures. 🎒
