import { decideProposal } from '@pulo/core/api/proposal-decision';
import {
  type GenerateProposalResponse,
  generateProposalBodySchema,
  idParamSchema,
  proposalDecisionBodySchema,
  weeklyProposalSchema,
} from '@pulo/core/api/schemas';
import { WEEKLY_AI } from '@pulo/core/config/decisions';
import { addDays, dateKeyOf, weekStartOf } from '@pulo/core/domain/day';
import { generateWeeklyProposal } from '@pulo/core/domain/ia/propose';
import { Prisma, dateKeyToDate, routineBlockMapper, weeklyProposalMapper } from '@pulo/db';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  ApiError,
  type AppEnv,
  type RouteDeps,
  assertNotInFuture,
  jsonBody,
  pathParams,
  requireMatch,
  requireSession,
  sameValue,
} from '../http';
import { summaryFromRows, weekSummaryReads } from '../queries';
import { blockSelect, proposalSelect } from '../selects';
import { conferirHorarios, travarRotina } from './blocks';

const returnedIds = z.array(z.object({ id: z.string() }));

/** Propostas semanais: `/api/proposals`. A decisão fica em @pulo/core/api/proposal-decision. */
export function proposalRoutes({ auth, db, now, ai, newId }: RouteDeps) {
  return new Hono<AppEnv>()
    .use(requireSession(auth))
    .get('/', async (c) => {
      const rows = await db.weeklyProposal.findMany({
        where: { userId: c.var.user.id },
        select: proposalSelect,
        orderBy: { weekStart: 'desc' },
      });
      return c.json({ proposals: rows.map(weeklyProposalMapper.toDomain) });
    })
    // Gera (ou devolve) a proposta da semana no servidor. Queries fixas: 6 leituras numa transação (4 do resumo, blocos,
    // propostas da janela da quarentena) e 1 INSERT, qualquer que seja a quantidade de dados. A IA só vê o resumo agregado.
    .post('/generate', jsonBody(generateProposalBodySchema), async (c) => {
      const { id: userId, metadata } = c.var.user;
      const serverNow = now();
      const weekStart = weekStartOf(c.req.valid('json').date ?? dateKeyOf(serverNow, metadata.timezone));
      const oldest = dateKeyToDate(addDays(weekStart, -7 * WEEKLY_AI.deniedCooldownWeeks));

      const [sessions, restDays, habitLogs, blockRows, proposalRows] = await db.$transaction([
        ...weekSummaryReads(db, userId, metadata.timezone, weekStart),
        db.routineBlock.findMany({ where: { userId }, select: blockSelect }),
        db.weeklyProposal.findMany({
          where: { userId, weekStart: { gte: oldest, lte: dateKeyToDate(weekStart) } },
          select: proposalSelect,
        }),
      ]);

      const outcome = await generateWeeklyProposal({
        summary: summaryFromRows(weekStart, metadata.timezone, { sessions, restDays, habitLogs }),
        blocks: blockRows.map(routineBlockMapper.toDomain),
        proposals: proposalRows.map(weeklyProposalMapper.toDomain),
        // IA desligada nas preferências: só a regra, o provedor não é chamado.
        client: metadata.aiEnabled ? ai.client : null,
        now: serverNow,
        newId: () => newId(serverNow),
        timeoutMs: ai.timeoutMs,
      });

      switch (outcome.kind) {
        case 'conhecendo':
        case 'sem_candidata':
          return c.json({ outcome: outcome.kind } satisfies GenerateProposalResponse);
        case 'existente':
          return c.json({ outcome: 'existente', proposal: outcome.proposal } satisfies GenerateProposalResponse);
        case 'proposta': {
          if (outcome.fallbackReason !== undefined) console.warn('proposta_ia_fallback', outcome.fallbackReason);
          try {
            const row = await db.weeklyProposal.create({
              data: weeklyProposalMapper.fromDomain(userId, outcome.proposal),
              select: proposalSelect,
            });
            return c.json({ outcome: 'proposta', proposal: weeklyProposalMapper.toDomain(row) } satisfies GenerateProposalResponse);
          } catch (error) {
            // Duas gerações ao mesmo tempo: a outra venceu a semana (índice único). Devolve a dela, sem criar de novo.
            if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
            const winner = await db.weeklyProposal.findUnique({
              where: { userId_weekStart: { userId, weekStart: dateKeyToDate(weekStart) } },
              select: proposalSelect,
            });
            if (!winner) throw error;
            return c.json({ outcome: 'existente', proposal: weeklyProposalMapper.toDomain(winner) } satisfies GenerateProposalResponse);
          }
        }
      }
    })
    // Decisão sobre a proposta: máquina de estados e blocos na MESMA transação, sob a trava da rotina (a mesma de
    // `/api/blocks`). Queries: 2 da sessão, a trava, proposta, blocos, UM UPDATE dos blocos (aceitar, editar, desfazer) e o da proposta. Negar não mexe nos blocos.
    .post('/:id/decision', pathParams(idParamSchema), jsonBody(proposalDecisionBodySchema), async (c) => {
      const { id } = c.req.valid('param');
      const body = c.req.valid('json');
      const userId = c.var.user.id;
      const serverNow = now();

      const done = await db.$transaction(
        async (tx) => {
          // Antes de ler: outro aparelho gravando a rotina (ou decidindo) espera, ou é esperado.
          await travarRotina(tx, userId);
          const row = await tx.weeklyProposal.findUnique({ where: { id_userId: { id, userId } }, select: proposalSelect });
          if (!row) throw new ApiError(404, 'nao_encontrado', 'Não encontrei essa sugestão.');
          const blockRows = await tx.routineBlock.findMany({
            where: { userId },
            select: blockSelect,
            orderBy: [{ weekday: 'asc' }, { startMinutes: 'asc' }],
          });
          const result = decideProposal(weeklyProposalMapper.toDomain(row), blockRows.map(routineBlockMapper.toDomain), body, serverNow);
          if (!result.ok) {
            const { code, message } = result.failure;
            throw new ApiError(code === 'corpo_invalido' ? 400 : 409, code, message);
          }
          if (!result.changed) return result;

          if (result.writes.length > 0) {
            const { writes } = result;
            conferirHorarios(blockRows.map(routineBlockMapper.toDomain), writes.map((w) => w.block));
            const updated = await tx.$queryRaw`
              UPDATE "routine_block" AS b SET
                "weekday" = t."weekday", "startMinutes" = t."startMinutes", "durationMinutes" = t."durationMinutes"
              FROM unnest(
                ${writes.map((w) => w.block.id)}::text[],
                ${writes.map((w) => w.block.weekday)}::smallint[],
                ${writes.map((w) => w.block.startMinutes)}::smallint[],
                ${writes.map((w) => w.block.durationMinutes)}::smallint[],
                ${writes.map((w) => w.expected.weekday)}::smallint[],
                ${writes.map((w) => w.expected.startMinutes)}::smallint[],
                ${writes.map((w) => w.expected.durationMinutes)}::smallint[]
              ) AS t("id", "weekday", "startMinutes", "durationMinutes", "oldWeekday", "oldStart", "oldDuration")
              WHERE b."id" = t."id" AND b."userId" = ${userId}
                AND b."weekday" = t."oldWeekday" AND b."startMinutes" = t."oldStart" AND b."durationMinutes" = t."oldDuration"
              RETURNING b."id"`;
            if (returnedIds.parse(updated).length !== writes.length) {
              throw new ApiError(409, 'bloco_mudou', 'Seu bloco mudou desde que a ideia foi feita. Atualize a semana para ver uma nova.');
            }
          }
          const { id: _id, userId: _owner, ...data } = weeklyProposalMapper.fromDomain(userId, result.proposal);
          const saved = await tx.weeklyProposal.update({ where: { id_userId: { id, userId } }, data, select: proposalSelect });
          return { ...result, proposal: weeklyProposalMapper.toDomain(saved) };
        },
      );
      return c.json({ proposal: done.proposal, blocks: done.blocks });
    })
    // A proposta nasce em `/generate` e é decidida em `/:id/decision`: aqui só dá para expirar uma pendente
    // (repetir o que já está gravado é aceito). Assim ninguém forja `origin: 'ia'` nem marca como aceita.
    .put('/:id', pathParams(idParamSchema), jsonBody(weeklyProposalSchema), async (c) => {
      const proposal = c.req.valid('json');
      requireMatch(c.req.valid('param').id, proposal.id, 'id_divergente');
      assertNotInFuture(proposal.decidedAt, now(), 'decidedAt');
      const userId = c.var.user.id;
      const where = { id_userId: { id: proposal.id, userId } };

      const saved = await db.$transaction(
        async (tx) => {
          // A mesma trava da decisão: expirar e decidir não se atropelam.
          await travarRotina(tx, userId);
          const row = await tx.weeklyProposal.findUnique({ where, select: proposalSelect });
          if (!row) throw new ApiError(404, 'nao_encontrado', 'Não encontrei essa sugestão.');
          const current = weeklyProposalMapper.toDomain(row);
          if (sameValue(current, proposal)) return current;
          const expired = { ...current, state: proposal.state, decidedAt: proposal.decidedAt };
          if (current.state !== 'pendente' || proposal.state !== 'expirada' || !sameValue(expired, proposal)) {
            throw new ApiError(409, 'proposta_transicao_invalida', 'Esta mudança de estado não é permitida.');
          }
          const { id: _id, userId: _owner, ...data } = weeklyProposalMapper.fromDomain(userId, proposal);
          return weeklyProposalMapper.toDomain(await tx.weeklyProposal.update({ where, data, select: proposalSelect }));
        },
      );
      return c.json({ proposal: saved });
    });
}
