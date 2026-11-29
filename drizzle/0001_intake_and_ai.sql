CREATE TABLE `app_settings` (
	`key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_by` varchar(36),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `app_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `feed_items` (
	`id` varchar(36) NOT NULL,
	`feed_id` varchar(36) NOT NULL,
	`guid_hash` varchar(64) NOT NULL,
	`url` varchar(2048) NOT NULL,
	`title` varchar(500) NOT NULL,
	`summary` text,
	`published_at` datetime(3) NOT NULL,
	`group_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `feed_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `feed_items_feed_guid_uq` UNIQUE(`feed_id`,`guid_hash`)
);
--> statement-breakpoint
CREATE TABLE `feeds` (
	`id` varchar(36) NOT NULL,
	`url` varchar(2048) NOT NULL,
	`url_hash` varchar(64) NOT NULL,
	`name` varchar(200) NOT NULL,
	`site_url` varchar(2048),
	`active` boolean NOT NULL DEFAULT true,
	`last_checked_at` datetime(3),
	`last_ok_at` datetime(3),
	`last_error` text,
	`failures` int NOT NULL DEFAULT 0,
	`etag` varchar(255),
	`last_modified` varchar(100),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `feeds_id` PRIMARY KEY(`id`),
	CONSTRAINT `feeds_urlHash_unique` UNIQUE(`url_hash`)
);
--> statement-breakpoint
CREATE TABLE `intake_groups` (
	`id` varchar(36) NOT NULL,
	`title` varchar(500) NOT NULL,
	`keywords` json NOT NULL,
	`item_count` int NOT NULL DEFAULT 0,
	`latest_at` datetime(3) NOT NULL,
	`status` enum('new','drafted','dismissed') NOT NULL DEFAULT 'new',
	`story_id` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `intake_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `app_settings` ADD CONSTRAINT `app_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_feed_id_feeds_id_fk` FOREIGN KEY (`feed_id`) REFERENCES `feeds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_group_id_intake_groups_id_fk` FOREIGN KEY (`group_id`) REFERENCES `intake_groups`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `intake_groups` ADD CONSTRAINT `intake_groups_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `feed_items_group_idx` ON `feed_items` (`group_id`);--> statement-breakpoint
CREATE INDEX `feed_items_published_idx` ON `feed_items` (`published_at`);--> statement-breakpoint
CREATE INDEX `intake_groups_status_idx` ON `intake_groups` (`status`,`latest_at`);