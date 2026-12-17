CREATE TABLE `tickets` (
	`identifier` text PRIMARY KEY NOT NULL,
	`work_item_id` text NOT NULL,
	`summary_json` text NOT NULL,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tickets_work_item_id_idx` ON `tickets` (`work_item_id`);--> statement-breakpoint
CREATE TABLE `workspace_tickets` (
	`workspace_id` text NOT NULL,
	`identifier` text NOT NULL,
	`source` text NOT NULL,
	`linked_at` integer NOT NULL,
	`hidden_at` integer,
	PRIMARY KEY(`workspace_id`, `identifier`),
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`identifier`) REFERENCES `tickets`(`identifier`) ON UPDATE no action ON DELETE cascade
);
