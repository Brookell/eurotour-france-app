CREATE TABLE `review_replies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`review_id` integer NOT NULL,
	`text` text NOT NULL,
	`author` text NOT NULL,
	`client_hash` text NOT NULL,
	`hidden` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `review_replies_review_idx` ON `review_replies` (`review_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `review_replies_client_idx` ON `review_replies` (`client_hash`,`created_at`);