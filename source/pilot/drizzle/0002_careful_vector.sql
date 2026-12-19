CREATE TABLE `research_jobs` (
	`reference` text PRIMARY KEY NOT NULL,
	`write_key` text,
	`report` text,
	`completed` text,
	FOREIGN KEY (`reference`) REFERENCES `sourcing_requests`(`reference`) ON UPDATE no action ON DELETE no action
);
