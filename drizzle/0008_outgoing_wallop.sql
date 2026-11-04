CREATE TABLE `spot_avatars` (
	`spot_id` integer PRIMARY KEY NOT NULL,
	`data_url` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `spots` ADD `avatar_version` integer DEFAULT 0 NOT NULL;