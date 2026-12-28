import { describe, expect, it } from 'vitest';
import { BookOpen, HeartPulse, Wallet } from 'lucide-react';
import { ModuleRegistry } from './registry';
import type { AppModule } from './types';

function makeModule(overrides: Partial<AppModule>): AppModule {
  return {
    id: 'sample',
    name: 'Amostra',
    shortName: 'Amostra',
    description: 'Módulo de teste',
    basePath: '/amostra',
    icon: BookOpen,
    accent: 'teal',
    order: 10,
    enabledByDefault: true,
    schemaVersion: 1,
    stores: [],
    component: () => null,
    ...overrides,
  };
}

describe('ModuleRegistry', () => {
  it('registers modules and returns them sorted by order', () => {
    const registry = new ModuleRegistry();
    registry.register(
      makeModule({ id: 'finance', name: 'Financeiro', basePath: '/financeiro', icon: Wallet, order: 30 }),
    );
    registry.register(
      makeModule({ id: 'health', name: 'Saúde', basePath: '/saude', icon: HeartPulse, order: 10 }),
    );
    registry.register(
      makeModule({ id: 'reading', name: 'Leituras', basePath: '/leituras', icon: BookOpen, order: 20 }),
    );

    expect(registry.getAll().map((m) => m.id)).toEqual([
      'health',
      'reading',
      'finance',
    ]);
  });

  it('rejects duplicate ids, duplicate paths, and invalid basePath', () => {
    const registry = new ModuleRegistry();
    registry.register(makeModule({ id: 'health', basePath: '/saude' }));

    expect(() =>
      registry.register(makeModule({ id: 'health', basePath: '/outro' })),
    ).toThrow(/já existe um módulo/i);

    expect(() =>
      registry.register(makeModule({ id: 'other', basePath: '/saude' })),
    ).toThrow(/rota "\/saude" já está registrada/i);

    expect(() =>
      registry.register(makeModule({ id: 'bad', basePath: 'sem-barra' })),
    ).toThrow(/começando com "\/"/i);
  });

  it('filters disabled modules and resolves nested paths', () => {
    const registry = new ModuleRegistry();
    registry.register(makeModule({ id: 'health', basePath: '/saude', order: 10 }));
    registry.register(makeModule({ id: 'finance', basePath: '/financeiro', order: 20 }));

    expect(registry.getEnabled(['finance']).map((m) => m.id)).toEqual(['health']);
    expect(registry.getByPath('/financeiro/gastos')?.id).toBe('finance');
    expect(registry.getByPath('/inexistente')).toBeUndefined();
  });
});
