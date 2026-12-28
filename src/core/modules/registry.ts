import type { AppModule } from './types';

export class ModuleRegistry {
  private readonly modules = new Map<string, AppModule>();

  register(mod: AppModule): void {
    if (!mod.id.trim()) {
      throw new Error('O módulo precisa de um id válido.');
    }
    if (!mod.basePath.startsWith('/')) {
      throw new Error(
        `O módulo "${mod.id}" deve definir basePath começando com "/".`,
      );
    }
    if (this.modules.has(mod.id)) {
      throw new Error(`Já existe um módulo registrado com o id "${mod.id}".`);
    }
    for (const existing of this.modules.values()) {
      if (existing.basePath === mod.basePath) {
        throw new Error(
          `A rota "${mod.basePath}" já está registrada pelo módulo "${existing.id}".`,
        );
      }
    }
    this.modules.set(mod.id, mod);
  }

  unregister(id: string): boolean {
    return this.modules.delete(id);
  }

  getAll(): AppModule[] {
    return [...this.modules.values()].sort(
      (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pt-BR'),
    );
  }

  getEnabled(disabledIds: readonly string[] = []): AppModule[] {
    const disabled = new Set(disabledIds);
    return this.getAll().filter((mod) => !disabled.has(mod.id));
  }

  getById(id: string): AppModule | undefined {
    return this.modules.get(id);
  }

  getByPath(pathname: string): AppModule | undefined {
    return this.getAll().find(
      (mod) =>
        pathname === mod.basePath || pathname.startsWith(`${mod.basePath}/`),
    );
  }

  clear(): void {
    this.modules.clear();
  }
}

export const moduleRegistry = new ModuleRegistry();
