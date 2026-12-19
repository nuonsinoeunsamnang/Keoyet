CREATE TABLE `sourcing_requests` (
	`reference` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`received_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`name` text NOT NULL,
	`contact` text NOT NULL,
	`organization` text,
	`locale` text NOT NULL,
	`description` text NOT NULL,
	`delivery` text,
	`needed_by` text,
	`attachments` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sourcing_requests_submission_id_unique` ON `sourcing_requests` (`submission_id`);