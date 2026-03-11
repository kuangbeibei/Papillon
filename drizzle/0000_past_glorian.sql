CREATE TABLE `api_endpoints` (
	`store` text PRIMARY KEY NOT NULL,
	`endpoint_url` text,
	`headers` text,
	`last_discovered_at` integer,
	`is_working` integer DEFAULT false
);
--> statement-breakpoint
CREATE TABLE `price_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` text NOT NULL,
	`store` text NOT NULL,
	`item_name` text NOT NULL,
	`current_price` real NOT NULL,
	`original_price` real,
	`discount_percent` real,
	`is_half_price` integer DEFAULT false,
	`promotion_label` text,
	`url` text NOT NULL,
	`scraped_at` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`search_keywords` text NOT NULL,
	`brands` text DEFAULT '[]' NOT NULL,
	`enabled` integer DEFAULT true,
	`created_at` integer NOT NULL
);
