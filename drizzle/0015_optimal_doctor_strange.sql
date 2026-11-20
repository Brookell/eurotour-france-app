CREATE TABLE `admin_logins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ok` integer DEFAULT 0 NOT NULL,
	`client_hash` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `admin_logins_client_idx` ON `admin_logins` (`client_hash`,`created_at`);