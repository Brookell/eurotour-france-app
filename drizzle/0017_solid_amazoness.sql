CREATE TABLE `backup_parts` (
	`backup_id` text NOT NULL,
	`part_id` text NOT NULL,
	`size` integer NOT NULL,
	`data` text NOT NULL,
	PRIMARY KEY(`backup_id`, `part_id`)
);
--> statement-breakpoint
CREATE INDEX `backup_parts_size_idx` ON `backup_parts` (`size`);--> statement-breakpoint
CREATE TABLE `backups` (
	`id` text PRIMARY KEY NOT NULL,
	`writer_hash` text NOT NULL,
	`manifest` text DEFAULT '' NOT NULL,
	`client_hash` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `backups_client_idx` ON `backups` (`client_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `backups_updated_idx` ON `backups` (`updated_at`);