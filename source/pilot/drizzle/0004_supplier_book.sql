CREATE TABLE `suppliers` (
	`key` text PRIMARY KEY NOT NULL,
	`updated` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`record` text NOT NULL
);
