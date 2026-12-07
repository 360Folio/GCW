ALTER TABLE `stories` ADD `kind` enum('news','opinion','report','infographic') DEFAULT 'news' NOT NULL;--> statement-breakpoint
ALTER TABLE `story_translations` ADD `author_name` varchar(120);--> statement-breakpoint
ALTER TABLE `story_translations` ADD `author_bio` varchar(300);--> statement-breakpoint
ALTER TABLE `story_translations` ADD `image_alt` varchar(1000);--> statement-breakpoint
CREATE INDEX `stories_kind_status_published_idx` ON `stories` (`kind`,`status`,`published_at`);