# Plano Maestro: Aplicativo Geral de Controle

> Gerado com base nos benchmarks reais do Maestro. Nível de raciocínio (Low/Medium/High): não há dados de benchmark suficientes para recomendar um nível específico; os placares abaixo mostram o esforço que cada fonte mediu.

- Perfil: Android (APK), Web, Dados do usuário

## Premissas iniciais

- **Escopo estrito:** altere apenas arquivos deste repositório/projeto. Se algo precisar mudar em outro projeto (ex.: `hub-ia`, outro app), não edite lá — registre a pendência ou entregue um prompt pronto para o usuário colar na conversa daquele projeto.
- **Entrega pronta (merge direto):** quando concluir e validar com testes, já deixe salvo na branch principal (`main`) — faça commit, push e merge sem parar perguntando se pode fazer merge. Só peça confirmação antes de ações destrutivas/irreversíveis (ex.: apagar dados ou remover secrets sem backup).
- **HubIA (se aplicável):** mantenha compatibilidade com o catálogo (`www/apps.json`), ícone `512×512` e resumo curto, **sem** criar APK ou site falso só para preencher botão. Referência técnica: `https://raw.githubusercontent.com/davissribeiro/hub-ia/main/INTEGRACAO_HUBIA.md`.
- **Android (desde a 1ª release):** assinatura fixa via GitHub Actions Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) — 1 keystore dedicada por app (facilita eventual publicação/venda na Google Play); entregar o `.jks` ao usuário para backup fora da VM (Drive privado ou download) e não apagar da VM antes da confirmação; nunca `assembleDebug` em release nem `.jks`/senha no repo. `.gitignore` com `*.apk`, `*.aab`, `*.jks`, `*.keystore`; `applicationId` fixo; `versionCode` crescente; `versionName` = tag semver limpa (`vX.Y.Z`, sem `-buildN`); `android:exported="true"` com `MAIN/LAUNCHER`; 1 único `.apk` universal assinado por Release pública; conferir `SHA-256` com `keytool -printcert -jarfile`.
- **Web (mobile-first):** URL pública `https://`, layout responsivo para celular (~360–412px), caminhos relativos (compatível com subcaminho do GitHub Pages) e contraste legível em tema claro/escuro.
- **Dados do usuário:** prever backup/exportação e importação em JSON e versionamento de schema (`schemaVersion` / migração) desde cedo; avisar antes de qualquer mudança que exija desinstalar app antigo.

## Resumo das etapas

| # | Fase | Status | Etapa | Dificuldade | Modelo recomendado | Alternativas |
|---|---|---|---|---|---|---|
| 1 | 1 | [x] | Arquitetura modular, design system e base do projeto | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 2 | 2 | [x] | Módulo de Saúde (registro diário, gráficos e estatísticas) | Intermediária | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 3 | 2 | [x] | Módulo de Compromissos, calendário e lembretes configuráveis | Intermediária | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 4 | 2 | [x] | Financeiro — Gastos, Contas Pessoais e Recorrentes | Intermediária | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 5 | 3 | [x] | Financeiro — Acertos Familiares e Investimentos com PIN/Padrão | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 6 | 4 | [x] | Estatísticas financeiras e visão consolidada | Intermediária | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 7 | 4 | [x] | Importadores (Saúde e Financeiro) e backup local JSON | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 8 | 5 | [x] | Sincronização em nuvem, autenticação e backup automático | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 9 | 6 | [x] | Refinamento de UI/UX, responsividade e estados vazios | Intermediária | **Gemini Helium** | Gemini 4 Carbon, Gemini 4 Hydrogen |
| 10 | 7 | [x] | Empacotamento PWA + Capacitor, notificações nativas e documentação final | Intermediária | **Gemini 4 Hydrogen** | - |
| 11 | 8 | [x] | Notas — Modelo de dados, migração de schema, trava compartilhada e regras Firestore | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 12 | 9 | [ ] | Notas — Módulo completo (Texto livre com listas ./-, Tópicos, Links e subaba Privadas) | Complexa | **Gemini 4 Neon** | Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium |
| 13 | 10 | [ ] | Notas — Refinamento de UI/UX mobile-first e validação ponta a ponta | Intermediária | **Gemini Helium** | Gemini 4 Carbon, Gemini 4 Hydrogen |
| 14 | 11 | [ ] | Release do Controle com Notas (Web, APK assinado e atualização HubIA) | Intermediária | **Gemini 4 Hydrogen** | - |

## Detalhamento

## [x] Etapa 1: Arquitetura modular, design system e base do projeto
- Situação: Concluída
- Depende de: nenhuma etapa
- Objetivo: Definir a arquitetura modular extensível (registry de módulos para facilitar novas áreas no futuro), stack PWA (React, TypeScript, Vite e Tailwind CSS), armazenamento offline-first com IndexedDB versionado, modelo de dados completo e layout responsivo mobile-first (pensado para WebView/Capacitor).
- Entrega verificável: Documento `docs/ARQUITETURA.md` com esquema de dados e guia de extensão de módulos + projeto configurado com navegação, tema, shell de módulos plugáveis e testes rodando.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 2: Módulo de Saúde (registro diário, gráficos e estatísticas)
- Situação: Concluída
- Depende de: etapa 1
- Objetivo: Implementar registro diário limpo com peso (observação opcional), sono (faixa h-h com cálculo atravessando meia-noite e observação), refeições (manhã, almoço, tarde e noite com marcação de "pulei") e exercícios/descanso; histórico, gráficos de evolução de peso e sono e estatísticas (dias pulando cada refeição, média de dias com exercício por semana, médias de sono e variação de peso).
- Entrega verificável: Módulo de Saúde funcional com CRUD, gráficos interativos, estatísticas e testes unitários dos cálculos de sono e métricas.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: a de menor custo entre as suficientes (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 3: Módulo de Compromissos, calendário e lembretes configuráveis
- Situação: Concluída
- Depende de: etapa 1
- Objetivo: Implementar cadastro/edição de compromissos (data, hora, título e observações), visualização em calendário mensal e lista do dia, e múltiplos lembretes configuráveis por evento (dia anterior às Xh, Xh antes, X dias antes, no horário) com camada abstrata de notificação pronta para web e Capacitor.
- Entrega verificável: Módulo de Compromissos com calendário, lista diária, múltiplos lembretes persistidos e testes do cálculo de horários de disparo.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: a de menor custo entre as suficientes (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 4: Financeiro — Gastos, Contas Pessoais e Recorrentes
- Situação: Concluída
- Depende de: etapa 1
- Objetivo: Implementar gastos mensais com categorias predefinidas + criação livre e observação opcional por item; contas pessoais fixas com dia de vencimento e reset automático das marcações a cada mês; e assinaturas/recorrentes (mensal, trimestral, anual) com projeção mensal integrada às contas.
- Entrega verificável: Submódulos de Gastos, Contas Pessoais e Recorrentes com filtro mensal, reset automático idempotente e testes de virada de mês.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: a de menor custo entre as suficientes (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 5: Financeiro — Acertos Familiares e Investimentos com PIN/Padrão
- Situação: Concluída
- Depende de: etapa 4
- Objetivo: Implementar controle de acertos por pessoa configurável (ex.: pai, mãe, irmã) com data de acerto flexível (ex.: dias 08–10), auxílio e lançamentos (+/-), opção de compartilhar/copiar resumo mensal formatado, rolagem automática de parcelas para o mês seguinte (com uma parcela a menos) e integração com Contas Pessoais. Implementar aba de Investimentos e Patrimônio (snapshots mensais por grupo) protegida por PIN ou padrão gráfico (criação obrigatória no primeiro acesso, bloqueio ao sair/reabrir e hash com salt).
- Entrega verificável: Submódulos de Acertos e Investimentos completos com compartilhamento, rolagem de parcelas, bloqueio por PIN/padrão e testes unitários.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 6: Estatísticas financeiras e visão consolidada
- Situação: Concluída
- Depende de: etapa 4, etapa 5
- Objetivo: Implementar painel de estatísticas financeiras com evolução mensal de gastos e patrimônio, médias por categoria, comparativo mês a mês e exportação limpa de resumo para apoiar análises financeiras (inclusive com IA).
- Entrega verificável: Painel financeiro com gráficos responsivos, filtros de período, exportação de resumo e testes dos cálculos de agregação.
- Tipo de trabalho: Dados e pesquisa
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: empate em tudo; a primeira na ordem de Meus modelos (Placares divididos)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Data Analysis: Gemini 4 Carbon 86.5, Gemini 4 Neon 85.3, Gemini 4 Hydrogen 83.2 | LiveBench 2.0 · Research: Gemini 4 Neon 94.5, Gemini 4 Carbon 92.5, Gemini Helium 91.4

## [x] Etapa 7: Importadores (Saúde e Financeiro) e backup local JSON
- Situação: Concluída
- Depende de: etapa 2, etapa 4, etapa 5
- Objetivo: Criar assistentes de importação dentro do app (mantendo o app limpo para qualquer usuário) com parser tolerante para os modelos `controle saude.txt` (datas sem ano, peso inline ou em linha própria, sono com observação, "pulei", "descanso") e `financeiro.txt` (Acertos com parcelas xN, Gastos com ou sem hífen, Contas Pessoais, Recorrentes e Investimentos), tela de pré-visualização editável e deduplicação antes de gravar, além de exportação/importação completa em JSON.
- Entrega verificável: Assistente de importação com prévia e backup JSON + testes com fixtures sintéticas sem dados pessoais reais.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 8: Sincronização em nuvem, autenticação e backup automático
- Situação: Concluída
- Depende de: etapa 2, etapa 3, etapa 4, etapa 5, etapa 7
- Objetivo: Implementar camada de nuvem e autenticação (Firebase Auth + Cloud Firestore com cache offline e regras de segurança por `uid`, mantendo suporte a uso 100% local sem conta) para backup automático contínuo e sincronização entre web e app, com indicador de status e resolução segura de conflitos.
- Entrega verificável: Login opcional, sincronia bidirecional em tempo real, regras de segurança documentadas/testadas e fluxo offline→online validado.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [x] Etapa 9: Refinamento de UI/UX, responsividade e estados vazios
- Situação: Concluída
- Depende de: etapa 6, etapa 7, etapa 8
- Objetivo: Revisar hierarquia visual, estados vazios (já que o app começa limpo), atalhos rápidos para importar/criar registros, acessibilidade, modo claro/escuro e consistência entre desktop, celular e WebView.
- Entrega verificável: Telas principais polidas e responsivas em mobile e desktop, bom contraste e navegação fluida.
- Tipo de trabalho: Interfaces, design e web
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: a de menor custo entre as suficientes (mais forte: Gemini 4 Neon) (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen
- Placares: LiveBench 2.0 · Design: Gemini 4 Neon 81.7, Gemini 4 Carbon 80.8, Gemini 4 Hydrogen 77.8 | Reference-Based Design: Gemini 4 Carbon 1807 (high), Gemini 4 Neon 1803 (xhigh), Gemini Helium 1794 (xhigh) | WebDev Arena: Gemini 4 Neon 1759 (xhigh), Gemini 4 Carbon 1757 (high), Gemini Helium 1755 (xhigh)

## [x] Etapa 10: Empacotamento PWA + Capacitor, notificações nativas e documentação final
- Situação: Concluída
- Depende de: etapa 3, etapa 8, etapa 9
- Objetivo: Configurar manifest/service worker PWA para web e projeto Capacitor (WebView) para Android/iOS, conectar os múltiplos lembretes de compromissos às notificações locais nativas, habilitar compartilhamento nativo do resumo de acertos e documentar instalação, deploy e como estender o app com novos módulos.
- Entrega verificável: Build web/PWA e projeto Capacitor prontos, checklist de testes de ponta a ponta e README atualizado.
- Tipo de trabalho: Aplicativos para celular
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Hydrogen
- Motivo: a de menor custo entre as suficientes (mais forte: Gemini 4 Neon) (Evidência limitada)
- Placares: Android Bench 2.0 · Taxa de aprovação: Gemini 4 Neon 33.3 (xhigh), Gemini 4 Hydrogen 28.7 (xhigh)
- Avisos: Sem medição comparável: Gemini 4 Carbon, Gemini Helium

## [x] Etapa 11: Notas — Modelo de dados, migração de schema, trava compartilhada e regras Firestore
- Situação: Concluída
- Depende de: etapa 10
- Objetivo: Definir a entidade `Note` (texto livre ou tópicos, `isPrivate`, `pinned`, `schemaVersion`, sem imagens pesadas para manter a sincronia leve), migrar o IndexedDB (`DB_VERSION` 1 para 2) de forma não destrutiva, integrar `notes` ao backup/exportação e restauração JSON retrocompatível e ao motor de sincronização Firestore, atualizar `firebase-blueprint.json` e `firestore.rules` (com auditoria e deploy em `controle-db`), e extrair a trava de PIN/padrão do Financeiro (`lock.ts` e `InvestmentsLockGate`) para o `core` reutilizando a mesma chave `investments_lock` sem afetar senhas já configuradas.
- Entrega verificável: Store `notes` no IndexedDB v2, repositório de Notas com CRUD/soft-delete/fixar, backup JSON e sync Firestore integrados, trava compartilhada entre Investimentos e Notas Privadas, regras Firestore auditadas/publicadas e testes unitários passando.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [ ] Etapa 12: Notas — Módulo completo (Texto livre com listas ./-, Tópicos, Links e subaba Privadas)
- Situação: Não iniciada
- Depende de: etapa 11
- Objetivo: Registrar o módulo `Notas` (`/notas`) como o **primeiro módulo (antes de Saúde)** no `moduleRegistry` e na navegação (desktop, mobile com 5 abas e resumo seguro na `HomePage` sem vazar notas privadas). Implementar o parser/renderizador de texto livre que identifica linhas iniciadas por traço (`-`), ponto (`. ` ou `•`) e asterisco (`*`) como lista dentro do texto livre (com continuação automática ao pressionar Enter), detecção segura de links clicáveis (`http`/`https`, abrindo com `@capacitor/browser` no Android), editor enxuto para **Texto livre** (apenas controles básicos) e **Tópicos** (lista de itens com marcação opcional e reordenação simples), além das subabas **Notas** e **Privadas** (bloqueada com a mesma senha/padrão do Financeiro e rebloqueio automático ao sair).
- Entrega verificável: Módulo de Notas funcional com subabas Notas e Privadas, formatos texto livre (com detecção de ponto/traço) e tópicos, links clicáveis seguros, busca/fixação, isolamento de conteúdo privado e testes unitários e de interface.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: é a única que chega perto da mais forte (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen, Gemini Helium
- Placares: LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Gemini 4 Neon 79, Gemini Helium 73.8 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh) | FrontierCode Leaderboard 2.0: Gemini 4 Neon 46.2 (high), Gemini 4 Carbon 42.6 (high), Gemini 4 Hydrogen 38.9 (xhigh)

## [ ] Etapa 13: Notas — Refinamento de UI/UX mobile-first e validação ponta a ponta
- Situação: Não iniciada
- Depende de: etapa 12
- Objetivo: Polir a ergonomia de leitura e edição em celular (360–412px e WebView Android com teclado virtual) e desktop: atalhos básicos no editor (inserir item de lista, alternar formato, fixar, mover entre Notas e Privadas, copiar/compartilhar), cartões legíveis com prévia limpa (nunca exibindo privadas fora da aba desbloqueada), estados vazios claros, contraste em tema claro/escuro e conforto da barra inferior com 5 itens.
- Entrega verificável: Interface responsiva polida e validada em tema claro/escuro e mobile/desktop, com `typecheck`, suíte de testes e `build` sem erros.
- Tipo de trabalho: Interfaces, design e web
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: a de menor custo entre as suficientes (mais forte: Gemini 4 Neon) (Evidência moderada)
- Alternativas: Gemini 4 Carbon, Gemini 4 Hydrogen
- Placares: LiveBench 2.0 · Design: Gemini 4 Neon 81.7, Gemini 4 Carbon 80.8, Gemini 4 Hydrogen 77.8 | Reference-Based Design: Gemini 4 Carbon 1807 (high), Gemini 4 Neon 1803 (xhigh), Gemini Helium 1794 (xhigh) | WebDev Arena: Gemini 4 Neon 1759 (xhigh), Gemini 4 Carbon 1757 (high), Gemini Helium 1755 (xhigh)

## [ ] Etapa 14: Release do Controle com Notas (Web, APK assinado e atualização HubIA)
- Situação: Não iniciada
- Depende de: etapa 13
- Objetivo: Incrementar `versionCode` e `versionName` em `android/app/build.gradle` e `package.json`, validar build web/PWA e Capacitor, fazer deploy web (se aplicável), integrar na `main` e publicar tag anotada `v1.6` para gerar o APK universal assinado via GitHub Actions com a keystore fixa (`ANDROID_KEYSTORE_*`), atualizando a documentação do projeto e registrando eventual ajuste de descrição no HubIA (`www/apps.json`) como pendência/prompt separado sem alterar outro repositório.
- Entrega verificável: Branch `main` atualizada, Release `v1.6` com `controle.apk` assinado publicado no GitHub e detectável pelo HubIA, e README/docs atualizados.
- Tipo de trabalho: Aplicativos para celular
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Hydrogen
- Motivo: a de menor custo entre as suficientes (mais forte: Gemini 4 Neon) (Evidência limitada)
- Placares: Android Bench 2.0 · Taxa de aprovação: Gemini 4 Neon 33.3 (xhigh), Gemini 4 Hydrogen 28.7 (xhigh)
- Avisos: Sem medição comparável: Gemini 4 Carbon, Gemini Helium
