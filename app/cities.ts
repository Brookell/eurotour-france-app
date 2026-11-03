// English and Chinese names for European cities, so a city typed in one language
// can be shown in the other. Cities not listed are shown exactly as the user typed them.
const cityNames: { en: string; zh: string }[] = [
  // France
  { en: "Paris", zh: "巴黎" },
  { en: "Aix-en-Provence", zh: "艾克斯" },
  { en: "Marseille", zh: "马赛" },
  { en: "Lyon", zh: "里昂" },
  { en: "Nice", zh: "尼斯" },
  { en: "Strasbourg", zh: "斯特拉斯堡" },
  { en: "Bordeaux", zh: "波尔多" },
  { en: "Toulouse", zh: "图卢兹" },
  { en: "Montpellier", zh: "蒙彼利埃" },
  { en: "Lille", zh: "里尔" },
  { en: "Nantes", zh: "南特" },
  { en: "Avignon", zh: "阿维尼翁" },
  { en: "Cannes", zh: "戛纳" },
  { en: "Annecy", zh: "阿讷西" },
  { en: "Grenoble", zh: "格勒诺布尔" },
  { en: "Colmar", zh: "科尔马" },
  // Italy
  { en: "Rome", zh: "罗马" },
  { en: "Florence", zh: "佛罗伦萨" },
  { en: "Venice", zh: "威尼斯" },
  { en: "Milan", zh: "米兰" },
  { en: "Naples", zh: "那不勒斯" },
  { en: "Pisa", zh: "比萨" },
  { en: "Bologna", zh: "博洛尼亚" },
  { en: "Turin", zh: "都灵" },
  { en: "Verona", zh: "维罗纳" },
  { en: "Cinque Terre", zh: "五渔村" },
  // Spain
  { en: "Barcelona", zh: "巴塞罗那" },
  { en: "Madrid", zh: "马德里" },
  { en: "Seville", zh: "塞维利亚" },
  { en: "Granada", zh: "格拉纳达" },
  { en: "Valencia", zh: "瓦伦西亚" },
  { en: "Málaga", zh: "马拉加" },
  // Portugal
  { en: "Lisbon", zh: "里斯本" },
  { en: "Porto", zh: "波尔图" },
  // Germany
  { en: "Berlin", zh: "柏林" },
  { en: "Munich", zh: "慕尼黑" },
  { en: "Hamburg", zh: "汉堡" },
  { en: "Frankfurt", zh: "法兰克福" },
  { en: "Cologne", zh: "科隆" },
  { en: "Heidelberg", zh: "海德堡" },
  { en: "Schwangau", zh: "施万高" },
  // Benelux
  { en: "Amsterdam", zh: "阿姆斯特丹" },
  { en: "Rotterdam", zh: "鹿特丹" },
  { en: "Lisse", zh: "利瑟" },
  { en: "Brussels", zh: "布鲁塞尔" },
  { en: "Bruges", zh: "布鲁日" },
  { en: "Ghent", zh: "根特" },
  { en: "Luxembourg City", zh: "卢森堡市" },
  // Switzerland & Austria
  { en: "Zurich", zh: "苏黎世" },
  { en: "Geneva", zh: "日内瓦" },
  { en: "Lucerne", zh: "卢塞恩" },
  { en: "Interlaken", zh: "因特拉肯" },
  { en: "Lauterbrunnen", zh: "劳特布伦嫩" },
  { en: "Vienna", zh: "维也纳" },
  { en: "Salzburg", zh: "萨尔茨堡" },
  { en: "Hallstatt", zh: "哈尔施塔特" },
  // Central & Eastern Europe
  { en: "Prague", zh: "布拉格" },
  { en: "Budapest", zh: "布达佩斯" },
  { en: "Kraków", zh: "克拉科夫" },
  { en: "Warsaw", zh: "华沙" },
  { en: "Wieliczka", zh: "维利奇卡" },
  { en: "Bratislava", zh: "布拉迪斯拉发" },
  { en: "Ljubljana", zh: "卢布尔雅那" },
  { en: "Bled", zh: "布莱德" },
  { en: "Sofia", zh: "索菲亚" },
  { en: "Bucharest", zh: "布加勒斯特" },
  { en: "Bran", zh: "布朗" },
  { en: "Tallinn", zh: "塔林" },
  { en: "Riga", zh: "里加" },
  { en: "Vilnius", zh: "维尔纽斯" },
  // South-east
  { en: "Athens", zh: "雅典" },
  { en: "Santorini", zh: "圣托里尼" },
  { en: "Dubrovnik", zh: "杜布罗夫尼克" },
  { en: "Split", zh: "斯普利特" },
  { en: "Plitvice", zh: "十六湖" },
  { en: "Istanbul", zh: "伊斯坦布尔" },
  { en: "Cappadocia", zh: "卡帕多奇亚" },
  { en: "Valletta", zh: "瓦莱塔" },
  { en: "Comino", zh: "科米诺岛" },
  // UK & Ireland
  { en: "London", zh: "伦敦" },
  { en: "Edinburgh", zh: "爱丁堡" },
  { en: "Manchester", zh: "曼彻斯特" },
  { en: "Oxford", zh: "牛津" },
  { en: "Cambridge", zh: "剑桥" },
  { en: "Dublin", zh: "都柏林" },
  { en: "Galway", zh: "戈尔韦" },
  // Nordics
  { en: "Copenhagen", zh: "哥本哈根" },
  { en: "Stockholm", zh: "斯德哥尔摩" },
  { en: "Oslo", zh: "奥斯陆" },
  { en: "Bergen", zh: "卑尔根" },
  { en: "Helsinki", zh: "赫尔辛基" },
  { en: "Reykjavík", zh: "雷克雅未克" },
  // Microstates
  { en: "Monaco", zh: "摩纳哥" },
  { en: "Vaduz", zh: "瓦杜兹" },
  { en: "San Marino", zh: "圣马力诺" },
  { en: "Vatican City", zh: "梵蒂冈" },
];

// Match "Kraków", "krakow" and "克拉科夫" alike.
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const lookup = new Map<string, { en: string; zh: string }>();
for (const city of cityNames) {
  lookup.set(normalize(city.en), city);
  lookup.set(normalize(city.zh), city);
}

export function localizeCity(name: string, lang: "en" | "zh") {
  return lookup.get(normalize(name))?.[lang] ?? name;
}
