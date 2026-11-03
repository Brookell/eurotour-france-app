CREATE TABLE `spot_photos` (
	`spot_id` integer PRIMARY KEY NOT NULL,
	`data_url` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
