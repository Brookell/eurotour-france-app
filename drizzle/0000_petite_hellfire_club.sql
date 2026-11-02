CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`place_id` text NOT NULL,
	`text` text NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`author` text NOT NULL,
	`client_hash` text NOT NULL,
	`hidden` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reviews_place_idx` ON `reviews` (`place_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `reviews_client_idx` ON `reviews` (`client_hash`,`created_at`);--> statement-breakpoint
CREATE TABLE `spots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`country` text NOT NULL,
	`city` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`cost` text DEFAULT '' NOT NULL,
	`student_deal` text DEFAULT '' NOT NULL,
	`tip` text NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`visited_month` text DEFAULT '' NOT NULL,
	`author` text NOT NULL,
	`client_hash` text NOT NULL,
	`hidden` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `spots_created_idx` ON `spots` (`created_at`);--> statement-breakpoint
CREATE INDEX `spots_client_idx` ON `spots` (`client_hash`,`created_at`);