-- Aynı kişi aynı içeriğe eşzamanlı yalnız bir açık şikâyet bırakabilir.
CREATE UNIQUE INDEX "HavuzReport_open_question_reporter" ON "HavuzReport" ("questionId", "reporterId") WHERE "status" = 'OPEN' AND "questionId" IS NOT NULL AND "reporterId" IS NOT NULL;
CREATE UNIQUE INDEX "HavuzReport_open_answer_reporter" ON "HavuzReport" ("answerId", "reporterId") WHERE "status" = 'OPEN' AND "answerId" IS NOT NULL AND "reporterId" IS NOT NULL;
