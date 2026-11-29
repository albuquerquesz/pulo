import type { Prisma } from '@pulo/db';

/**
 * Colunas lidas de cada tabela (nunca `userId`: a rota já sabe de quem é). Cada `select` serve de entrada
 * para o `toDomain` do mapeador correspondente. Sem `select` aberto, só o que a rota usa.
 */
export const blockSelect = {
  id: true,
  weekday: true,
  startMinutes: true,
  durationMinutes: true,
  kind: true,
  title: true,
  icon: true,
} as const satisfies Prisma.RoutineBlockSelect;

export const habitSelect = {
  id: true,
  title: true,
  weekdays: true,
  state: true,
  goalId: true,
  icon: true,
  color: true,
  period: true,
  reminderMinutes: true,
  reminderOn: true,
} as const satisfies Prisma.HabitSelect;

export const habitLogSelect = { habitId: true, date: true, doneAt: true } as const satisfies Prisma.HabitLogSelect;

export const sessionSelect = {
  id: true,
  blockId: true,
  startedAt: true,
  endedAt: true,
  plannedMinutes: true,
  state: true,
  pausedMs: true,
  pausedSince: true,
  intention: true,
  habitId: true,
  goalId: true,
  taskId: true,
  criadaEm: true,
} as const satisfies Prisma.FocusSessionSelect;

export const restDaySelect = { date: true } as const satisfies Prisma.RestDaySelect;

export const freezeUseSelect = { date: true, vistoEm: true } as const satisfies Prisma.FreezeUseSelect;

export const proposalSelect = {
  id: true,
  weekStart: true,
  state: true,
  patternText: true,
  reasonText: true,
  changes: true,
  origin: true,
  createdAt: true,
  decidedAt: true,
} as const satisfies Prisma.WeeklyProposalSelect;

export const mascotSelect = { phase: true, careDays: true, updatedAt: true } as const satisfies Prisma.MascotStateSelect;

export const goalSelect = {
  id: true,
  title: true,
  why: true,
  targetDate: true,
  state: true,
  milestones: true,
  createdAt: true,
  completedAt: true,
  icon: true,
  color: true,
} as const satisfies Prisma.GoalSelect;

export const achievementSelect = { achievement: true, conquistadaEm: true } as const satisfies Prisma.AchievementSelect;

export const goalChestSelect = { goalId: true, abertoEm: true, joias: true } as const satisfies Prisma.GoalChestSelect;

export const islandPurchaseSelect = { item: true, cost: true, createdAt: true } as const satisfies Prisma.IslandPurchaseSelect;

export const roomSpotSelect = { x: true, y: true, rotation: true, comodo: true } as const satisfies Prisma.RoomPlacementSelect;

export const roomDecorSelect = { ...islandPurchaseSelect, placement: { select: roomSpotSelect } } as const satisfies Prisma.IslandPurchaseSelect;

export const taskSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  position: true,
  priority: true,
  dueDate: true,
  tags: true,
  goalId: true,
  pomodorosEstimated: true,
  createdAt: true,
  completedAt: true,
} as const satisfies Prisma.TaskSelect;

export const taskSubtaskSelect = { id: true, taskId: true, title: true, done: true, position: true } as const satisfies Prisma.TaskSubtaskSelect;

export const taskCommentSelect = { id: true, taskId: true, body: true, createdAt: true } as const satisfies Prisma.TaskCommentSelect;

export const taskEventSelect = { id: true, taskId: true, kind: true, de: true, para: true, createdAt: true } as const satisfies Prisma.TaskEventSelect;

export const noteSelect = {
  id: true,
  kind: true,
  date: true,
  title: true,
  body: true,
  pinned: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.NoteSelect;
