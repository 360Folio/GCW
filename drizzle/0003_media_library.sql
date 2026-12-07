CREATE TABLE `media` (
	`id` varchar(36) NOT NULL,
	`url` varchar(255) NOT NULL,
	`width` int,
	`height` int,
	`bytes` int,
	`credit` varchar(255),
	`alt_en` varchar(1000),
	`alt_ur` varchar(1000),
	`caption_en` varchar(500),
	`caption_ur` varchar(500),
	`uploaded_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `media_id` PRIMARY KEY(`id`),
	CONSTRAINT `media_url_unique` UNIQUE(`url`)
);
--> statement-breakpoint
ALTER TABLE `media` ADD CONSTRAINT `media_uploaded_by_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `media_created_idx` ON `media` (`created_at`);--> statement-breakpoint
INSERT INTO `media` (`id`, `url`, `credit`, `created_at`, `updated_at`)
SELECT UUID(), `featured_image_url`, MAX(`featured_image_credit`), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3)
FROM `stories`
WHERE `featured_image_url` LIKE '/media/%'
GROUP BY `featured_image_url`;
