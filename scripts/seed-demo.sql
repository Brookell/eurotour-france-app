-- Demo content for LOCAL DEVELOPMENT ONLY, so the app doesn't look empty while testing.
-- The authors below are fictional demo users, not real students. Don't load this into the
-- production database: people would read these as real students' posts and ratings.
-- Photos are from Wikimedia Commons. Load into the local D1 file with:
--   sqlite3 .wrangler/state/v3/d1/miniflare-D1DatabaseObject/<hash>.sqlite < scripts/seed-demo.sql
-- Re-running is safe: it removes the previous demo rows first.
DELETE FROM reviews WHERE client_hash = 'demo-seed';
DELETE FROM spots WHERE client_hash = 'demo-seed';

INSERT INTO spots (country, city, name, name_zh, category, cost, tip, tags, image, image_file, author, client_hash, created_at) VALUES
('CZ', 'Prague', 'Letná Beer Garden', '莱特纳公园啤酒花园', 'Viewpoint', '一杯啤酒的钱',
 '傍晚去，在 Letná 公园的啤酒花园坐下，可以看到老城和一座座桥。比老城广场附近便宜很多，本地人也多。', '["Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Praha%2C_Letn%C3%A1%2C_sad.jpg/960px-Praha%2C_Letn%C3%A1%2C_sad.jpg', 'Praha,_Letná,_sad.jpg',
  'Leo', 'demo-seed', datetime('now', '-2 hours')),
('PT', 'Lisbon', 'LX Factory', 'LX 创意工厂', 'City Walk', '免费逛',
 '老工厂改造的创意园区，有咖啡馆、小店和很多涂鸦。里面的书店 Ler Devagar 特别好拍，周末人比较多。', '["Free", "Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Lisboa_LX_Factory_1.jpg/960px-Lisboa_LX_Factory_1.jpg', 'Lisboa_LX_Factory_1.jpg',
  'Mia', 'demo-seed', datetime('now', '-6 hours')),
('HU', 'Budapest', 'Great Market Hall', '布达佩斯中央市场', 'Landmark', '',
 '布达佩斯的中央市场。一楼可以买匈牙利红椒粉当伴手礼，二楼有小吃摊，推荐试试炸面饼 lángos。', '["Rainy Day"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/VasarcsarnokFotoThalerTamas.JPG/960px-VasarcsarnokFotoThalerTamas.JPG', 'VasarcsarnokFotoThalerTamas.JPG',
  'Jason', 'demo-seed', datetime('now', '-1 day')),
('NL', 'Amsterdam', 'NDSM Wharf', 'NDSM 船厂', 'City Walk', '渡轮免费',
 '从中央车站后面坐免费渡轮过去，旧船厂里到处是涂鸦和艺术工作室，和市中心完全是两种感觉。', '["Free"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/NDSM_werf_Amsterdam_%2815411760015%29.jpg/960px-NDSM_werf_Amsterdam_%2815411760015%29.jpg', 'NDSM_werf_Amsterdam_(15411760015).jpg',
  'Chloe', 'demo-seed', datetime('now', '-2 days')),
('ES', 'Barcelona', 'Bunkers del Carmel', '卡梅尔碉堡观景台', 'Viewpoint', '免费',
 '看巴塞罗那全景和日落的好地方。上山有点累，早点去占位置，带点吃的喝的。去之前查一下最新的开放规定。', '["Free", "Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Tur%C3%B3_Rovira.jpg/960px-Tur%C3%B3_Rovira.jpg', 'Turó_Rovira.jpg',
  'Emma', 'demo-seed', datetime('now', '-3 days'));

-- Demo reviews: overall + value always, plus the two aspects of each place's category.
INSERT INTO reviews (place_id, rating, aspects, text, tags, author, client_hash, created_at) VALUES
((SELECT 'spot-' || id FROM spots WHERE name = 'Letná Beer Garden' AND client_hash = 'demo-seed'), 5,
 '{"overall":5,"value":5,"scenery":5,"crowd":4}', '日落时坐在这里看河上的桥，一杯啤酒就能待一晚上，强烈推荐。', '["worthIt","cheap"]',
 'Jason', 'demo-seed', datetime('now', '-90 minutes')),
((SELECT 'spot-' || id FROM spots WHERE name = 'LX Factory' AND client_hash = 'demo-seed'), 4,
 '{"overall":4,"value":4,"atmosphere":5,"scenery":3}', 'Great vibe on a Sunday, the bookshop alone is worth the trip.', '["photos"]',
 'Chloe', 'demo-seed', datetime('now', '-5 hours')),
((SELECT 'spot-' || id FROM spots WHERE name = 'Great Market Hall' AND client_hash = 'demo-seed'), 4,
 '{"overall":4,"value":4,"scenery":4,"crowd":2}', '中午人超级多，建议上午去。二楼的炸面饼好吃但有点油。', '["crowded"]',
 'Mia', 'demo-seed', datetime('now', '-20 hours')),
('fr-eiffel-tower', 4,
 '{"overall":4,"value":3,"scenery":5,"crowd":2}', '晚上整点的闪灯很美，但排队真的很久，走楼梯上二层能省不少时间。', '["worthIt","crowded"]',
 'Leo', 'demo-seed', datetime('now', '-2 days')),
('fr-eiffel-tower', 5,
 '{"overall":5,"value":4,"scenery":5,"crowd":3}', 'Went at opening time on a weekday, barely any queue. The view from the second floor is enough.', '["weekdays"]',
 'Mia', 'demo-seed', datetime('now', '-4 days')),
('it-colosseum', 5,
 '{"overall":5,"value":4,"scenery":5,"crowd":2}', '一定要提前在官网抢票，现场根本买不到。和古罗马广场一起逛了一整天。', '["worthIt","crowded"]',
 'Emma', 'demo-seed', datetime('now', '-3 days')),
('louvre', 4,
 '{"overall":4,"value":4,"crowd":2,"access":5}', '蒙娜丽莎前面全是人，反而是其他展厅人少又好看，别只盯着那一幅。', '["crowded"]',
 'Jason', 'demo-seed', datetime('now', '-6 days')),
('cz-charles-bridge', 5,
 '{"overall":5,"value":5,"scenery":5,"crowd":3}', '早上七点去的，桥上几乎没人，雾里的布拉格太好看了。', '["photos","worthIt"]',
 'Chloe', 'demo-seed', datetime('now', '-8 days')),
('es-sagrada-familia', 5,
 '{"overall":5,"value":4,"scenery":5,"crowd":3}', '下午阳光从彩色玻璃照进来的时候，整个教堂都是彩色的，订下午的票！', '["worthIt","photos"]',
 'Leo', 'demo-seed', datetime('now', '-10 days'));
