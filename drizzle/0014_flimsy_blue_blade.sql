CREATE TABLE `transfers` (
	`code` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`ttl_minutes` integer DEFAULT 15 NOT NULL,
	`client_hash` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `transfers_client_idx` ON `transfers` (`client_hash`,`created_at`);