import { StickyNote } from 'lucide-react';
import type { AppModule } from '@/core/modules/types';
import { NotesModulePage } from './NotesModulePage';

export const notesModule: AppModule = {
  id: 'notes',
  name: 'Notas',
  shortName: 'Notas',
  description:
    'Anotações em texto livre ou tópicos, com listas automáticas, links clicáveis e área privada protegida.',
  basePath: '/notas',
  icon: StickyNote,
  accent: 'teal',
  order: 5,
  enabledByDefault: true,
  schemaVersion: 1,
  stores: ['notes'],
  component: NotesModulePage,
};
