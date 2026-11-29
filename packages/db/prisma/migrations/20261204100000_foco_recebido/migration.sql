-- Quando o servidor recebeu cada sessão de foco: os tetos de joias valem para o que chega depois deles.
-- Sem valor padrão: o histórico fica nulo e paga como antes.
ALTER TABLE "focus_session" ADD COLUMN "criadaEm" TIMESTAMPTZ(3);
