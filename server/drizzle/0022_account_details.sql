ALTER TABLE `payment_methods` ADD COLUMN `account_type` text NOT NULL DEFAULT 'unclassified' CHECK (`account_type` in ('checking', 'savings', 'credit_card', 'benefit_card', 'cash', 'unclassified'));--> statement-breakpoint
ALTER TABLE `payment_methods` ADD COLUMN `institution` text;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD COLUMN `holder` text;--> statement-breakpoint
ALTER TABLE `payment_methods` ADD COLUMN `last_digits` text CHECK (`last_digits` is null or (length(`last_digits`) = 4 and `last_digits` not glob '*[^0-9]*'));--> statement-breakpoint
ALTER TABLE `payment_methods` ADD COLUMN `closing_day` integer CHECK (`closing_day` is null or (`closing_day` between 1 and 31 and `account_type` = 'credit_card'));--> statement-breakpoint
ALTER TABLE `payment_methods` ADD COLUMN `due_day` integer CHECK (`due_day` is null or (`due_day` between 1 and 31 and `account_type` = 'credit_card'));--> statement-breakpoint
UPDATE `payment_methods` SET `account_type` = 'credit_card' WHERE `balance_type` = 'credit';--> statement-breakpoint
UPDATE `payment_methods` SET `account_type` = 'checking' WHERE `balance_type` = 'debit';
