# Arquitetura — Aplicativo Geral de Controle

Este documento define a arquitetura técnica, o esquema de dados versionado e o guia de extensão do aplicativo **Controle**.

---

## 1. Princípios de projeto

1. **Base limpa para qualquer pessoa:** nenhum dado pessoal é embutido no código-fonte. O app abre pronto para uso e oferecerá assistentes de importação (Saúde, Financeiro e backup JSON) dentro da própria interface.
2. **Offline-first (local-first):** todas as leituras e gravações acontecem primeiro em **IndexedDB** no dispositivo. O app funciona mesmo sem internet e sem conta na nuvem.
3. **Extensível por módulos plugáveis:** cada domínio (Saúde, Compromissos, Financeiro e futuras áreas) é registrado como um módulo autocontido em `src/modules/` e descoberto dinamicamente via `ModuleRegistry`.
4. **Uma base para Web e App (WebView/Capacitor):** layout *mobile-first* com suporte a `safe-area-inset`, navegação inferior no celular e barra lateral no desktop, além de abstrações de plataforma para notificações e compartilhamento.
5. **Nuvem desacoplada e opcional:** a sincronização entre Web e App será acoplada na Etapa 8 atrás de um contrato `SyncAdapter` (inicialmente com Firebase Auth + Cloud Firestore, mantendo liberdade para trocar de provedor ou usar 100% local).

---

## 2. Stack técnica

| Camada | Tecnologia | Papel |
|---|---|---|
| UI & Roteamento | React 19, TypeScript (strict), React Router 7 | SPA responsiva e tipada |
| Build & Estilo | Vite 6, Tailwind CSS 4, Lucide Icons | Build rápido e design system baseado em tokens CSS |
| Armazenamento local | IndexedDB (`idb`) | Banco local estruturado, assíncrono e versionado |
| Testes | Vitest, Testing Library, `jsdom`, `fake-indexeddb` | Testes unitários, de banco local e de interface |
| Servidor estático | Node.js `http` (`server.js`) | Entrega SPA leve pronta para preview local e Cloud Run |
| Nuvem *(Etapa 8)* | Firebase Auth + Cloud Firestore (via `SyncAdapter`) | Backup automático e sincronia bidirecional |
| App nativo *(Etapa 10)* | PWA + Capacitor (WebView Android/iOS) | Instalação, notificações locais de lembretes e compartilhamento |

---

## 3. Estrutura de diretórios

```text
controle/
├── docs/
│   └── ARQUITETURA.md           # Este documento
├── public/
│   └── icon.svg                 # Ícone do app
├── src/
│   ├── core/
│   │   ├── modules/             # Contrato AppModule e ModuleRegistry
│   │   ├── notifications/       # Contrato de agendamento de lembretes (Web/Capacitor)
│   │   ├── platform/            # Abertura segura de links, PWA e compartilhamento
│   │   ├── preferences/         # Contexto de tema e módulos ativos (persistido em app_meta)
│   │   ├── security/            # Trava compartilhada PIN/padrão (PBKDF2-SHA256 com salt)
│   │   ├── storage/             # Esquema IndexedDB, migrações e Repository<T> genérico
│   │   ├── sync/                # Contrato SyncAdapter e estados de sincronização
│   │   └── types/               # Entidades de domínio e base SyncableRecord
│   ├── components/
│   │   ├── layout/              # AppShell (sidebar desktop, bottom nav mobile, top bar)
│   │   ├── security/            # PrivateLockGate compartilhado (Investimentos e Notas Privadas)
│   │   └── ui/                  # Primitivos do design system (Button, Card, Badge, EmptyState)
│   ├── modules/
│   │   ├── notes/               # Módulo Notas (Etapas 11–13, primeiro da lista)
│   │   ├── health/              # Módulo Saúde (Etapa 2)
│   │   ├── appointments/        # Módulo Compromissos (Etapa 3)
│   │   ├── finance/             # Módulo Financeiro (Etapas 4, 5 e 6)
│   │   └── index.ts             # Registro central dos módulos built-in
│   ├── pages/
│   │   ├── HomePage.tsx         # Hub dinâmico dos módulos ativos
│   │   └── SettingsPage.tsx     # Tema, ativação de módulos e futuros controles de dados
│   ├── test/
│   │   └── setup.ts             # Polyfills (fake-indexeddb, matchMedia, jest-dom)
│   ├── App.tsx
│   ├── index.css                # Tokens de cor, tipografia, superfícies claro/escuro
│   └── main.tsx
├── server.js                    # Servidor estático SPA com fallback e /healthz
├── PLANO_MAESTRO.md             # Plano acompanhado pelo Maestro
└── AGENTS.md                    # Regras de acompanhamento do projeto
```

---

## 4. Esquema de dados e IndexedDB versionado

- **Nome do banco:** `controle-app-db`
- **Versão atual:** `2` (`DB_VERSION = 2` em `src/core/storage/db.ts`)
- **Estratégia de migração:** cada aumento de versão executa apenas o bloco incremental `if (oldVersion < N)` dentro de `upgrade()`, preservando registros existentes.

### 4.1 Base comum (`SyncableRecord`)

Todos os registros de domínio compartilham metadados padronizados para facilitar auditoria, soft-delete e sincronia offline → nuvem:

```ts
export interface SyncableRecord {
  id: string;
  createdAt: string;                          // ISO-8601 UTC
  updatedAt: string;                          // ISO-8601 UTC (base para resolução de conflito LWW)
  deletedAt?: string | null;                  // Soft delete para propagar exclusões na nuvem
  syncStatus: 'local' | 'pending' | 'synced';
  ownerId?: string | null;                    // Preenchido quando autenticado na nuvem
  schemaVersion: number;                      // Versão do schema da entidade
}
```

### 4.2 Stores do IndexedDB (v2)

| Store | KeyPath | Índices | Finalidade |
|---|---|---|---|
| `notes` | `id` | `by_updatedAt`, `by_format` | Notas pessoais em texto livre (`text`, com detecção de listas `.`/`-` e links) ou `topics` (itens marcáveis), com `isPrivate` e `pinned` |
| `health_entries` | `id` | `by_date` (unique), `by_updatedAt` | Registro diário de peso (c/ obs.), sono (`h-h` atravessando meia-noite + obs.), 4 refeições (c/ flag `skipped` para "pulei") e exercício/descanso |
| `appointments` | `id` | `by_startAt`, `by_date`, `by_updatedAt` | Compromissos com data, hora, título, observações e lista de múltiplos lembretes configuráveis |
| `finance_expenses` | `id` | `by_month`, `by_category`, `by_updatedAt` | Gastos mensais por categoria (predefinida ou livre), valor e observação opcional |
| `finance_categories` | `id` | `by_name` (unique) | Lista de categorias predefinidas + categorias criadas livremente pelo usuário |
| `finance_bills` | `id` | `by_dueDay`, `by_updatedAt` | Contas pessoais fixas (ex.: Vivo, Nubank, Fies) e vínculo opcional com Acertos |
| `finance_bill_checks` | `id` | `by_month`, `by_billId` | Marcações de pago por `billId + YYYY-MM` — garante reset automático natural a cada mês |
| `finance_recurring` | `id` | `by_frequency`, `by_updatedAt` | Assinaturas e cobranças recorrentes (`monthly`, `quarterly`, `annual`) com dia/mês de cobrança |
| `finance_settlement_people` | `id` | `by_updatedAt` | Pessoas de acerto (ex.: Pais, Irmã), janela de acerto flexível (ex.: dias 08–10) e auxílio opcional |
| `finance_settlement_items` | `id` | `by_person_month`, `by_month`, `by_updatedAt` | Lançamentos de acerto (`credit`/`debit`), data, controle de parcelas (`installmentsRemaining`/`installmentsTotal`) e `seriesId` para rolagem mensal |
| `finance_investments` | `id` | `by_month`, `by_updatedAt` | Snapshots mensais de patrimônio agrupados (Reserva, Investido, Fluxo de caixa, Apostas ou grupos customizados) |
| `app_meta` | `key` | — | Preferências (`theme`, `disabledModules`), hash/salt compartilhado do PIN/padrão (`investments_lock`) e estado da última sincronização |

### 4.3 Regras importantes de domínio já refletidas no modelo

- **Reset mensal de Contas Pessoais:** em vez de apagar marcações antigas, o status de pago vive em `finance_bill_checks` indexado por `month` (`YYYY-MM`). Ao virar o mês, todas as contas aparecem desmarcadas automaticamente e o histórico anterior permanece consultável.
- **Rolagem de parcelas em Acertos:** cada lançamento parcelado guarda `seriesId`, `installmentsTotal` e `installmentsRemaining`. Ao gerar o mês seguinte, itens com `installmentsRemaining > 1` são projetados com `installmentsRemaining - 1` de forma idempotente (evitando duplicação pelo par `seriesId + month`).
- **Proteção compartilhada (Investimentos e Notas Privadas):** o PIN ou padrão gráfico nunca é salvo em texto puro — armazena-se `{ type: 'pin' | 'pattern', hash, salt }` em `app_meta` (`investments_lock`, derivado via Web Crypto PBKDF2-SHA256). O estado desbloqueado vive apenas em memória da sessão e trava novamente ao sair da aba, minimizar o app ou reabrir.
- **Lembretes múltiplos em Compromissos:** cada compromisso aceita um array `reminders` combinando quantas regras o usuário quiser (`day_before_at`, `hours_before`, `days_before`, `at_time`).

---

## 5. Como adicionar um novo módulo no futuro

O app foi desenhado para crescer sem precisar mexer na navegação principal nem no roteador toda vez que surgir uma nova área (por exemplo, *Leituras*, *Hábitos*, *Veículo*, *Estudos*).

### Passo a passo

1. **Crie a pasta do módulo** em `src/modules/<nome-do-modulo>/`:
   - `index.ts` — exporta o objeto `AppModule`
   - `pages/` e `components/` — telas e componentes próprios
   - `repository.ts` — usa `createRepository('<store>')` de `src/core/storage/repository.ts`
2. **Se precisar de nova store no IndexedDB:**
   - Adicione a interface da entidade (estendendo `SyncableRecord`) em `src/core/types/entities.ts`.
   - Declare o nome da store em `ControleDBSchema` (`src/core/storage/db.ts`), incremente `DB_VERSION` e adicione o bloco incremental `if (oldVersion < N)` em `upgrade()`.
3. **Exporte o manifesto `AppModule`** em `src/modules/<nome>/index.ts`:
   ```ts
   import { BookOpen } from 'lucide-react';
   import type { AppModule } from '@/core/modules/types';
   import { ReadingModulePage } from './ReadingModulePage';

   export const readingModule: AppModule = {
     id: 'reading',
     name: 'Leituras',
     shortName: 'Leituras',
     description: 'Livros em andamento, metas e anotações.',
     basePath: '/leituras',
     icon: BookOpen,
     accent: 'emerald',
     order: 40,
     enabledByDefault: true,
     schemaVersion: 1,
     stores: ['reading_items'],
     component: ReadingModulePage,
   };
   ```
4. **Registre o módulo em uma linha** em `src/modules/index.ts`:
   ```ts
   registerModule(readingModule);
   ```
5. **Pronto!** O módulo passa a aparecer automaticamente:
   - Na **barra lateral (desktop)** e na **barra inferior (mobile)**;
   - No **hub da página inicial** (`HomePage`);
   - Nas **rotas do React Router** (`App.tsx`);
   - Na tela de **Configurações** para o usuário ativar ou ocultar quando quiser.

---

## 6. Contratos de plataforma e nuvem

- **Sincronização (`src/core/sync/`):** `SyncAdapter` (`getState`, `subscribe`, `pushPending`, `pullChanges`, `syncNow`) implementado por `FirestoreSyncAdapter` (`firestoreSync.ts`) com resolução de conflito *Last-Write-Wins* (LWW) e fallback transparente 100% local quando desconectado.
- **Notificações (`src/core/notifications/`):** `NotificationScheduler` (`isSupported`, `getPermission`, `requestPermission`, `scheduleForAppointment`, `cancelForAppointment`) com fachada unificada (`index.ts`) que alterna automaticamente entre `CapacitorNotificationScheduler` (WebView nativo Android/iOS) e `WebNotificationScheduler` (navegador).
- **Compartilhamento (`src/core/platform/share.ts`):** abstração multiplataforma (`Capacitor Share` -> `Web Share API` -> área de transferência) usada no envio de resumos de Acertos.

