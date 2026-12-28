import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { DomainStoreName } from '@/core/types/entities';

export type ModuleAccent = 'emerald' | 'sky' | 'amber' | 'rose' | 'teal';

export interface ModuleSubRoute {
  path: string;
  label: string;
  component: ComponentType;
}

export interface AppModule {
  /** Unique stable identifier (e.g. 'health', 'appointments', 'finance') */
  id: string;
  /** Full Portuguese display name */
  name: string;
  /** Short label for compact mobile bottom navigation */
  shortName: string;
  /** Brief description shown on Home and Settings */
  description: string;
  /** Route prefix starting with '/' (e.g. '/saude') */
  basePath: string;
  icon: LucideIcon;
  accent: ModuleAccent;
  /** Ascending sort order in navigation */
  order: number;
  enabledByDefault: boolean;
  schemaVersion: number;
  /** IndexedDB stores owned by this module */
  stores: DomainStoreName[];
  /** Root component rendered at basePath */
  component: ComponentType;
  /** Optional nested routes mounted under basePath */
  subRoutes?: ModuleSubRoute[];
  /** Planned capabilities shown while a module shell is being expanded */
  capabilities?: string[];
}
