CREATE TABLE `accounts` (
	`owner` text PRIMARY KEY NOT NULL,
	`nickname` text,
	`library` text DEFAULT '{}' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`spot` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `photo_spot` ON `photos` (`spot`,`created`);--> statement-breakpoint
CREATE INDEX `photo_owner` ON `photos` (`owner`,`created`);