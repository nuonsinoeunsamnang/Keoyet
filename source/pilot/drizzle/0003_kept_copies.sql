CREATE TABLE `research_copies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reference` text NOT NULL,
	`replaced` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`report` text NOT NULL,
	FOREIGN KEY (`reference`) REFERENCES `sourcing_requests`(`reference`) ON UPDATE no action ON DELETE no action
);
