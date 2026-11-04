CREATE TABLE `review_photos` (
	`review_id` integer PRIMARY KEY NOT NULL,
	`data_url` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE `reviews` ADD `has_photo` integer DEFAULT 0 NOT NULL;