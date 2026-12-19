CREATE TABLE `pilot_updates` (
	`id` text PRIMARY KEY NOT NULL,
	`reference` text NOT NULL,
	`created` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`entry` text NOT NULL,
	FOREIGN KEY (`reference`) REFERENCES `sourcing_requests`(`reference`) ON UPDATE no action ON DELETE no action
);
