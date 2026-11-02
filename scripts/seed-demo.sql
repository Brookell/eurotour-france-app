-- Demo shares for local development only, so "Latest from students" isn't empty while testing.
-- Posted as "EuroTour 小编" (the team), not as real students. Photos are from Wikimedia Commons. Load into the local D1 file with:
--   sqlite3 .wrangler/state/v3/d1/miniflare-D1DatabaseObject/<hash>.sqlite < scripts/seed-demo.sql
-- Re-running is safe: it removes the previous demo rows first.
DELETE FROM spots WHERE client_hash = 'demo-seed';

INSERT INTO spots (country, city, name, category, cost, tip, tags, image, image_file, author, client_hash, created_at) VALUES
('CZ', 'Prague', 'Letná Beer Garden', 'Viewpoint', '一杯啤酒的钱',
 '傍晚去，在 Letná 公园的啤酒花园坐下，可以看到老城和一座座桥。比老城广场附近便宜很多，本地人也多。', '["Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Praha%2C_Letn%C3%A1%2C_sad.jpg/960px-Praha%2C_Letn%C3%A1%2C_sad.jpg', 'Praha,_Letná,_sad.jpg',
  'EuroTour 小编', 'demo-seed', datetime('now', '-2 hours')),
('PT', 'Lisbon', 'LX Factory', 'Hidden Gem', '免费逛',
 '老工厂改造的创意园区，有咖啡馆、小店和很多涂鸦。里面的书店 Ler Devagar 特别好拍，周末人比较多。', '["Free", "Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cf/Lisboa_LX_Factory_1.jpg/960px-Lisboa_LX_Factory_1.jpg', 'Lisboa_LX_Factory_1.jpg',
  'EuroTour 小编', 'demo-seed', datetime('now', '-6 hours')),
('HU', 'Budapest', 'Great Market Hall', 'Food', '',
 '布达佩斯的中央市场。一楼可以买匈牙利红椒粉当伴手礼，二楼有小吃摊，推荐试试炸面饼 lángos。', '["Rainy Day"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/VasarcsarnokFotoThalerTamas.JPG/960px-VasarcsarnokFotoThalerTamas.JPG', 'VasarcsarnokFotoThalerTamas.JPG',
  'EuroTour 小编', 'demo-seed', datetime('now', '-1 day')),
('NL', 'Amsterdam', 'NDSM Wharf', 'Art', '渡轮免费',
 '从中央车站后面坐免费渡轮过去，旧船厂里到处是涂鸦和艺术工作室，和市中心完全是两种感觉。', '["Free", "Hidden Gem"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/NDSM_werf_Amsterdam_%2815411760015%29.jpg/960px-NDSM_werf_Amsterdam_%2815411760015%29.jpg', 'NDSM_werf_Amsterdam_(15411760015).jpg',
  'EuroTour 小编', 'demo-seed', datetime('now', '-2 days')),
('ES', 'Barcelona', 'Bunkers del Carmel', 'Viewpoint', '免费',
 '看巴塞罗那全景和日落的好地方。上山有点累，早点去占位置，带点吃的喝的。去之前查一下最新的开放规定。', '["Free", "Photo Spot"]', 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Tur%C3%B3_Rovira.jpg/960px-Tur%C3%B3_Rovira.jpg', 'Turó_Rovira.jpg',
  'EuroTour 小编', 'demo-seed', datetime('now', '-3 days'));
