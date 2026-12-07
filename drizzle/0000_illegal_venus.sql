CREATE TABLE `qr_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`slug` text,
	`content` text NOT NULL,
	`design` text NOT NULL,
	`paused` integer DEFAULT false NOT NULL,
	`starts_at` text,
	`ends_at` text,
	`scan_limit` integer,
	`scan_count` integer DEFAULT 0 NOT NULL,
	`password_hash` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qr_codes_slug` ON `qr_codes` (`slug`);--> statement-breakpoint
CREATE INDEX `qr_codes_user` ON `qr_codes` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `files` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`r2_key` text NOT NULL,
	`filename` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `files_user` ON `files` (`user_id`);--> statement-breakpoint
CREATE TABLE `visitor_salts` (
	`day` text PRIMARY KEY NOT NULL,
	`salt` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scans` (
	`id` text PRIMARY KEY NOT NULL,
	`code_id` text NOT NULL,
	`user_id` text NOT NULL,
	`at` text NOT NULL,
	`day` text NOT NULL,
	`hour` integer NOT NULL,
	`country` text,
	`city` text,
	`device` text NOT NULL,
	`os` text NOT NULL,
	`browser` text NOT NULL,
	`visitor` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `scans_code_day` ON `scans` (`code_id`,`day`);--> statement-breakpoint
CREATE INDEX `scans_user_day` ON `scans` (`user_id`,`day`);--> statement-breakpoint
CREATE TABLE `unlock_tokens` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`code_id` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `unlock_tokens_code` ON `unlock_tokens` (`code_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
