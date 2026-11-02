ALTER TABLE `reviews` ADD `rating` integer;--> statement-breakpoint
ALTER TABLE `reviews` ADD `aspects` text DEFAULT '{}' NOT NULL;