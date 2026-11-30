import { createFileRoute } from '@tanstack/react-router';

import { NotasScreen } from '@/features/notas/NotasScreen';

export const Route = createFileRoute('/_abas/notas')({ component: NotasScreen });
