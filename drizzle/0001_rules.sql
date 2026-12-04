CREATE TABLE `rules` (
	`id` text PRIMARY KEY NOT NULL,
	`pattern` text NOT NULL,
	`match_field` text NOT NULL,
	`action` text NOT NULL,
	`category_id` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade
);
