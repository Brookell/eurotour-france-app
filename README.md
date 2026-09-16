# EuroTour France

<p align="center">
  <a href="#english">English</a> ·
  <a href="#中文">中文</a>
</p>

---

<a id="english"></a>

## English

Language: **English** | [切换到中文](#中文)

**A pocket-sized France survival kit for exchange students.**

EuroTour France is a mobile-first travel companion for students doing an exchange in France. It is not trying to be another giant travel guide full of perfectly polished tourist plans. It is for the real exchange-student rhythm: class at 9, paperwork at 11, a cheap lunch somewhere, maybe a museum if it rains, maybe a train this weekend if the budget behaves.

The app helps students find places that are practical, fun, affordable, and easy to save into actual plans.

## The Vibe

Imagine opening the app and asking:

- What can I do near my exchange city?
- Is this place free, student-friendly, or secretly expensive?
- Is it good for a rainy afternoon?
- Is this worth a weekend trip?
- Can I save it somewhere better than a chaotic camera roll?

EuroTour France answers those questions without making the user feel like they are planning a corporate retreat.

## What You Can Do

- Start with a smooth one-question-at-a-time onboarding flow
- Set your exchange city, school, name, and interests
- Switch the whole app between English and Chinese
- Browse recommendations based on your exchange city
- Search places by city, category, keyword, and student-life situations
- Use quick filters like `Free`, `Student deal`, `Rainy day`, `Weekend`, and `Near school`
- Open places directly in Google Maps
- Save places into lists like `Want to go`, `Weekend plan`, `Near school`, and `Been there`
- Check in at places you have visited
- Read student-focused place details, including budget, visit length, booking tips, and transport notes
- Build a profile with travel titles, achievements, weekly quests, and progress

## Student-Friendly Details

Instead of only showing a pretty place card, EuroTour France tries to answer the practical stuff:

- Estimated cost
- Best visit length
- Best time to go
- Whether booking is needed
- How to get there
- Whether it is better for rain, weekends, or low-budget plans

Because sometimes the most important travel question is not "Is it beautiful?" but "Can I go after class without ruining my budget?"

## Screens And Flows

- `Onboarding`: one question per screen, with smooth step transitions
- `Home`: recommendations shaped by the user's exchange city
- `Search`: keyword search, city filters, category filters, and student scenario filters
- `Saved`: grouped travel lists for real planning
- `Detail`: practical student info, Google Maps, check-in, and save actions
- `Profile`: exchange identity, achievements, check-ins, quests, and travel progress

## Tech Stack

- React 19
- Vinext
- Vite
- Tailwind CSS
- Cloudflare-ready project shape
- Drizzle-ready database scaffolding
- Google Places proxy routes prepared for future API integration

## Getting Started

```bash
npm install
npm run dev
```

Then open:

```bash
http://localhost:3000
```

## Useful Commands

```bash
npm run dev
npm run lint
npm run build
npm test
```

## Google Places Setup

The app includes API route scaffolding for Google Places search, details, and photos.

Create a local `.env` file from the example:

```bash
cp .env.example .env
```

Then add:

```bash
GOOGLE_PLACES_API_KEY=your_key_here
```

The current prototype also works with local curated place data, so a Google key is optional during early UI development.

## Project Structure

```text
app/
  page.tsx                    Main app experience
  api/google-places/          Google Places proxy routes
docs/
  google-places.md            API setup notes
db/
  schema.ts                   Database schema starting point
tests/
  rendered-html.test.mjs      Basic render verification
```

## Next Ideas

- Real authentication for saved activity
- Persistent saved lists, check-ins, reviews, and profile progress
- Google Places-backed live search, ratings, and photos
- School-aware nearby recommendations
- Lightweight weekend route planning
- More structured student reviews, including budget, queue time, and booking advice

---

<a id="中文"></a>

## 中文

语言：**中文** | [Switch to English](#english)

**一个给法国交换生用的口袋旅行小助手。**

EuroTour France 是一个面向在法国交换学生的移动端旅行 app 原型。它不是那种“完美游客路线大全”，而是更贴近交换生活本身：早上上课，中午赶材料，下午想找个不贵的地方坐坐，雨天想去博物馆，周末又想坐火车去另一个城市看看。

它想帮交换生快速找到那些真的有用、好玩、预算友好，而且可以顺手存进计划里的地点。

## 它的感觉

打开 app 的时候，你可能真正想问的是：

- 我交换城市附近有什么可以去？
- 这个地方免费吗？有学生优惠吗？
- 下雨天适不适合去？
- 周末跑一趟值不值？
- 能不能别再把想去的地方丢进一堆截图里？

EuroTour France 就是围绕这些问题设计的。它更像一个懂交换生活节奏的小工具，而不是一本严肃的旅游手册。

## 现在可以做什么

- 用一步一个问题的方式完成初始设置
- 设置姓名、交换学校、交换城市和兴趣偏好
- 在英文和中文之间切换整个 app
- 根据交换城市获得首页推荐
- 按城市、分类、关键词和学生场景搜索地点
- 使用 `免费`、`学生优惠`、`雨天适合`、`周末`、`学校附近` 等快速筛选
- 直接跳转到 Google Maps 查看地点
- 把地点保存到 `想去`、`周末计划`、`学校附近`、`已去过` 等清单
- 对去过的地点进行打卡
- 在详情页查看学生实用信息，比如预算、建议停留时间、预约建议和交通提示
- 在个人页查看称号、成就、本周挑战和探索进度

## 更适合学生的信息

相比只展示一张漂亮的地点卡片，EuroTour France 更关心这些实际问题：

- 大概要花多少钱
- 适合待多久
- 什么时候去更合适
- 是否需要提前预约
- 怎么过去更方便
- 是否适合雨天、周末或低预算计划

因为对交换生来说，很多时候最重要的问题不是“这个地方美不美”，而是“我下课后能不能去，而且不会把预算花爆”。

## 页面和流程

- `Onboarding`：一步一个问题，丝滑完成初始设置
- `Home`：根据交换城市推荐地点
- `Search`：关键词、城市、分类和学生场景筛选
- `Saved`：把收藏地点整理成真正能用的清单
- `Detail`：学生实用信息、Google Maps、打卡和收藏清单操作
- `Profile`：交换身份、荣誉称号、打卡、挑战和探索进度

## 技术栈

- React 19
- Vinext
- Vite
- Tailwind CSS
- Cloudflare-ready project shape
- Drizzle-ready database scaffolding
- 已预留 Google Places API 代理路由

## 本地运行

```bash
npm install
npm run dev
```

然后打开：

```bash
http://localhost:3000
```

## 常用命令

```bash
npm run dev
npm run lint
npm run build
npm test
```

## Google Places 配置

项目已经包含 Google Places 搜索、详情和照片的 API route scaffolding。

先从示例文件创建本地环境变量：

```bash
cp .env.example .env
```

然后填写：

```bash
GOOGLE_PLACES_API_KEY=your_key_here
```

当前原型也内置了一批本地地点数据，所以早期 UI 开发时没有 Google key 也可以运行。

## 项目结构

```text
app/
  page.tsx                    主 app 体验
  api/google-places/          Google Places 代理路由
docs/
  google-places.md            API 配置说明
db/
  schema.ts                   数据库 schema 起点
tests/
  rendered-html.test.mjs      基础渲染验证
```

## 后续可以继续做

- 真正的登录和用户身份
- 持久化收藏、打卡、评论和个人进度
- 接入 Google Places 的实时搜索、评分和照片
- 根据交换学校推荐附近地点
- 轻量周末路线规划
- 更结构化的学生评论，比如预算、排队时间和预约建议

## License

This is currently a student project prototype. Add a license before distributing or accepting external contributions.
