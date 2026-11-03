-- EuroTour usage summary. Run against production with `npm run stats`.
-- "visitors" = browsers that opened the app that day (each counts once a day);
-- "new users" = people who finished or skipped onboarding.

-- Last 14 days
SELECT date(created_at) AS day,
       SUM(type = 'visit') AS visitors,
       SUM(type = 'join') AS new_users
FROM events
WHERE created_at >= datetime('now', '-14 days')
GROUP BY day
ORDER BY day DESC;

-- All time
SELECT (SELECT COUNT(*) FROM events WHERE type = 'join') AS total_users,
       (SELECT COUNT(*) FROM events WHERE type = 'visit') AS total_daily_visits,
       (SELECT COUNT(*) FROM spots WHERE hidden = 0) AS shared_places,
       (SELECT COUNT(*) FROM reviews WHERE hidden = 0) AS reviews,
       (SELECT COUNT(*) FROM reports WHERE target_type != 'app') AS reports,
       (SELECT COUNT(*) FROM reports WHERE target_type = 'app') AS feedback;

-- Where new users do their exchange
SELECT city, COUNT(*) AS users
FROM events
WHERE type = 'join' AND city != ''
GROUP BY city
ORDER BY users DESC
LIMIT 10;
