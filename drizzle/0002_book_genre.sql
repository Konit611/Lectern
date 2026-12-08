ALTER TABLE "books" ADD COLUMN "genre" text;--> statement-breakpoint
-- 이미 가져온 책의 장르 채우기 (books.ts·collections.ts와 같은 값)
UPDATE "books" SET "genre" = '철학', "title" = 'Meditations', "author" = 'Marcus Aurelius' WHERE "source" = 'gutenberg' AND "source_id" = '15877';--> statement-breakpoint
UPDATE "books" SET "genre" = '소설' WHERE "source" = 'gutenberg' AND "source_id" = '1982';--> statement-breakpoint
UPDATE "books" SET "genre" = '시' WHERE "source" = 'wikisource' AND "source_id" = '하늘과 바람과 별과 시 (1948년)';
