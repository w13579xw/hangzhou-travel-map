CREATE TABLE `logins` (
	`owner` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`username_key` text NOT NULL,
	`email` text NOT NULL,
	`salt` text NOT NULL,
	`password_hash` text NOT NULL,
	`recovery_hash` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `logins_username_key_unique` ON `logins` (`username_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `logins_email_unique` ON `logins` (`email`);