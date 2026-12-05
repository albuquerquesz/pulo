-- Web Push (PWA): aparelhos inscritos e o canal por tipo de aviso. Só acrescenta; nenhum dado existente é lido nem alterado.
-- Reverter (se preciso): DROP TABLE "push_preference"; DROP TABLE "push_subscription"; DROP TYPE "push_status";

-- CreateEnum
CREATE TYPE "push_status" AS ENUM ('ativa', 'expirada');

-- CreateTable
CREATE TABLE "push_subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "userAgent" TEXT,
    "status" "push_status" NOT NULL DEFAULT 'ativa',
    "failureCount" SMALLINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSuccessAt" TIMESTAMPTZ(3),
    "lastFailureAt" TIMESTAMPTZ(3),

    CONSTRAINT "push_subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_preference" (
    "userId" TEXT NOT NULL,
    "habitos" BOOLEAN NOT NULL DEFAULT false,
    "noite" BOOLEAN NOT NULL DEFAULT false,
    "proposta" BOOLEAN NOT NULL DEFAULT false,
    "silencioInicio" SMALLINT,
    "silencioFim" SMALLINT,
    "lastTestAt" TIMESTAMPTZ(3),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_preference_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_subscription_endpoint_key" ON "push_subscription"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscription_userId_status_idx" ON "push_subscription"("userId", "status");

-- AddForeignKey
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_preference" ADD CONSTRAINT "push_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Restrições que o Prisma não expressa no schema.
ALTER TABLE "push_subscription"
  ADD CONSTRAINT "push_subscription_endpoint_check" CHECK ("endpoint" LIKE 'https://%' AND char_length("endpoint") <= 2048),
  ADD CONSTRAINT "push_subscription_failure_check" CHECK ("failureCount" >= 0);

ALTER TABLE "push_preference"
  ADD CONSTRAINT "push_preference_silencio_inicio_check" CHECK ("silencioInicio" IS NULL OR "silencioInicio" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "push_preference_silencio_fim_check" CHECK ("silencioFim" IS NULL OR "silencioFim" BETWEEN 0 AND 1439),
  ADD CONSTRAINT "push_preference_silencio_par_check" CHECK (("silencioInicio" IS NULL) = ("silencioFim" IS NULL));
