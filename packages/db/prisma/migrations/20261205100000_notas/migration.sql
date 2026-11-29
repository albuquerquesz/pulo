-- Notas livres e diário. Só cria um tipo e uma tabela novos; nenhuma linha existente muda.
-- CreateEnum
CREATE TYPE "note_kind" AS ENUM ('diario', 'nota');

-- CreateTable
CREATE TABLE "note" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "note_kind" NOT NULL,
    "date" DATE,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "pinned" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "note_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "note_userId_date_key" ON "note"("userId", "date");

-- AddForeignKey
ALTER TABLE "note" ADD CONSTRAINT "note_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Restrições de domínio que o Prisma não expressa.
ALTER TABLE "note"
  ADD CONSTRAINT "note_date_check" CHECK (("kind" = 'diario') = ("date" IS NOT NULL));
