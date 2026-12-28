# Plano Maestro: Aplicativo Geral de Controle

> Gerado com base nos benchmarks reais do Maestro. Nível de raciocínio (Low/Medium/High): não há dados de benchmark suficientes para recomendar um nível específico; os placares abaixo mostram o esforço que cada fonte mediu.

## Resumo das etapas

| # | Fase | Status | Etapa | Dificuldade | Modelo recomendado | Alternativas |
|---|---|---|---|---|---|---|
| 1 | 1 | [x] | Arquitetura modular, design system e base do projeto | Complexa | **Gemini 4 Neon** | Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5 |
| 2 | 2 | [ ] | Módulo de Saúde (registro diário, gráficos e estatísticas) | Intermediária | **Gemini Helium** | Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon |
| 3 | 2 | [ ] | Módulo de Compromissos, calendário e lembretes configuráveis | Intermediária | **Gemini Helium** | Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon |
| 4 | 2 | [ ] | Financeiro — Gastos, Contas Pessoais e Recorrentes | Intermediária | **Gemini Helium** | Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon |
| 5 | 3 | [ ] | Financeiro — Acertos Familiares e Investimentos com PIN/Padrão | Complexa | **Gemini 4 Neon** | Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5 |
| 6 | 4 | [ ] | Estatísticas financeiras e visão consolidada | Intermediária | **Gemini Helium** | Gemini 4 Carbon, Gemini 4 Neon, Claude Opus 5.5 |
| 7 | 4 | [ ] | Importadores (Saúde e Financeiro) e backup local JSON | Complexa | **Gemini 4 Neon** | Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5 |
| 8 | 5 | [ ] | Sincronização em nuvem, autenticação e backup automático | Complexa | **Gemini 4 Neon** | Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5 |
| 9 | 6 | [ ] | Refinamento de UI/UX, responsividade e estados vazios | Intermediária | **Gemini 4 Neon** | Claude Sonnet 5.5, Gemini 4 Carbon, Gemini 4 Hydrogen |
| 10 | 7 | [ ] | Empacotamento PWA + Capacitor, notificações nativas e documentação final | Intermediária | **Gemini 4 Hydrogen** | - |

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
- Motivo: indicada no plano (Placares divididos)
- Palpite da IA (Gemini 4 Neon): sem comparação suficiente nesta etapa
- Alternativas: Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 2: Módulo de Saúde (registro diário, gráficos e estatísticas)
- Situação: Não iniciada
- Depende de: etapa 1
- Objetivo: Implementar registro diário limpo com peso (observação opcional), sono (faixa h-h com cálculo atravessando meia-noite e observação), refeições (manhã, almoço, tarde e noite com marcação de "pulei") e exercícios/descanso; histórico, gráficos de evolução de peso e sono e estatísticas (dias pulando cada refeição, média de dias com exercício por semana, médias de sono e variação de peso).
- Entrega verificável: Módulo de Saúde funcional com CRUD, gráficos interativos, estatísticas e testes unitários dos cálculos de sono e métricas.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: indicada no plano; nos placares ela não fica à frente das outras, confira (Placares divididos)
- Palpite da IA (Gemini Helium): sem comparação suficiente nesta etapa
- Alternativas: Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 3: Módulo de Compromissos, calendário e lembretes configuráveis
- Situação: Não iniciada
- Depende de: etapa 1
- Objetivo: Implementar cadastro/edição de compromissos (data, hora, título e observações), visualização em calendário mensal e lista do dia, e múltiplos lembretes configuráveis por evento (dia anterior às Xh, Xh antes, X dias antes, no horário) com camada abstrata de notificação pronta para web e Capacitor.
- Entrega verificável: Módulo de Compromissos com calendário, lista diária, múltiplos lembretes persistidos e testes do cálculo de horários de disparo.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: indicada no plano; nos placares ela não fica à frente das outras, confira (Placares divididos)
- Palpite da IA (Gemini Helium): sem comparação suficiente nesta etapa
- Alternativas: Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 4: Financeiro — Gastos, Contas Pessoais e Recorrentes
- Situação: Não iniciada
- Depende de: etapa 1
- Objetivo: Implementar gastos mensais com categorias predefinidas + criação livre e observação opcional por item; contas pessoais fixas com dia de vencimento e reset automático das marcações a cada mês; e assinaturas/recorrentes (mensal, trimestral, anual) com projeção mensal integrada às contas.
- Entrega verificável: Submódulos de Gastos, Contas Pessoais e Recorrentes com filtro mensal, reset automático idempotente e testes de virada de mês.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: indicada no plano; nos placares ela não fica à frente das outras, confira (Placares divididos)
- Palpite da IA (Gemini Helium): sem comparação suficiente nesta etapa
- Alternativas: Gemini 4 Neon, Claude Sonnet 5.5, Gemini 4 Carbon
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 5: Financeiro — Acertos Familiares e Investimentos com PIN/Padrão
- Situação: Não iniciada
- Depende de: etapa 4
- Objetivo: Implementar controle de acertos por pessoa configurável (ex.: pai, mãe, irmã) com data de acerto flexível (ex.: dias 08–10), auxílio e lançamentos (+/-), opção de compartilhar/copiar resumo mensal formatado, rolagem automática de parcelas para o mês seguinte (com uma parcela a menos) e integração com Contas Pessoais. Implementar aba de Investimentos e Patrimônio (snapshots mensais por grupo) protegida por PIN ou padrão gráfico (criação obrigatória no primeiro acesso, bloqueio ao sair/reabrir e hash com salt).
- Entrega verificável: Submódulos de Acertos e Investimentos completos com compartilhamento, rolagem de parcelas, bloqueio por PIN/padrão e testes unitários.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: indicada no plano (Placares divididos)
- Palpite da IA (Gemini 4 Neon): sem comparação suficiente nesta etapa
- Alternativas: Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 6: Estatísticas financeiras e visão consolidada
- Situação: Não iniciada
- Depende de: etapa 4, etapa 5
- Objetivo: Implementar painel de estatísticas financeiras com evolução mensal de gastos e patrimônio, médias por categoria, comparativo mês a mês e exportação limpa de resumo para apoiar análises financeiras (inclusive com IA).
- Entrega verificável: Painel financeiro com gráficos responsivos, filtros de período, exportação de resumo e testes dos cálculos de agregação.
- Tipo de trabalho: Dados e pesquisa
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini Helium
- Motivo: indicada no plano; nos placares ela não fica à frente das outras, confira (Placares divididos)
- Palpite da IA (Gemini Helium): sem comparação suficiente nesta etapa
- Alternativas: Gemini 4 Carbon, Gemini 4 Neon, Claude Opus 5.5
- Placares: LiveBench 2.0 · Data Analysis: Gemini 4 Carbon 86.5, Gemini 4 Neon 85.3, Gemini 4 Hydrogen 83.2 | LiveBench 2.0 · Research: Gemini 4 Neon 94.5, Gemini 4 Carbon 92.5, Gemini Helium 91.4

## [ ] Etapa 7: Importadores (Saúde e Financeiro) e backup local JSON
- Situação: Não iniciada
- Depende de: etapa 2, etapa 4, etapa 5
- Objetivo: Criar assistentes de importação dentro do app (mantendo o app limpo para qualquer usuário) com parser tolerante para os modelos `controle saude.txt` (datas sem ano, peso inline ou em linha própria, sono com observação, "pulei", "descanso") e `financeiro.txt` (Acertos com parcelas xN, Gastos com ou sem hífen, Contas Pessoais, Recorrentes e Investimentos), tela de pré-visualização editável e deduplicação antes de gravar, além de exportação/importação completa em JSON.
- Entrega verificável: Assistente de importação com prévia e backup JSON + testes com fixtures sintéticas sem dados pessoais reais.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: indicada no plano (Placares divididos)
- Palpite da IA (Gemini 4 Neon): sem comparação suficiente nesta etapa
- Alternativas: Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 8: Sincronização em nuvem, autenticação e backup automático
- Situação: Não iniciada
- Depende de: etapa 2, etapa 3, etapa 4, etapa 5, etapa 7
- Objetivo: Implementar camada de nuvem e autenticação (Firebase Auth + Cloud Firestore com cache offline e regras de segurança por `uid`, mantendo suporte a uso 100% local sem conta) para backup automático contínuo e sincronização entre web e app, com indicador de status e resolução segura de conflitos.
- Entrega verificável: Login opcional, sincronia bidirecional em tempo real, regras de segurança documentadas/testadas e fluxo offline→online validado.
- Tipo de trabalho: Programação e engenharia de software
- Dificuldade: Complexa
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: indicada no plano (Placares divididos)
- Palpite da IA (Gemini 4 Neon): sem comparação suficiente nesta etapa
- Alternativas: Claude Sonnet 5.5, Gemini 4 Carbon, Claude Opus 5.5
- Placares: FrontierCode-AA 2.0: Claude Sonnet 5.5 41.9 (max), Gemini Helium 40.2 (xhigh) | LiveBench 2.0 · Coding: Gemini 4 Carbon 83.3, Claude Opus 5.5 79.3, Gemini 4 Neon 79 | Artificial Analysis Coding Agent Index v2.1: Gemini 4 Neon 59 (xhigh), Gemini 4 Carbon 55 (high), Gemini 4 Hydrogen 52 (xhigh)
- Avisos: Alguns placares de código não mediram todos os modelos dentro do Antigravity

## [ ] Etapa 9: Refinamento de UI/UX, responsividade e estados vazios
- Situação: Não iniciada
- Depende de: etapa 6, etapa 7, etapa 8
- Objetivo: Revisar hierarquia visual, estados vazios (já que o app começa limpo), atalhos rápidos para importar/criar registros, acessibilidade, modo claro/escuro e consistência entre desktop, celular e WebView.
- Entrega verificável: Telas principais polidas e responsivas em mobile e desktop, bom contraste e navegação fluida.
- Tipo de trabalho: Interfaces, design e web
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Neon
- Motivo: tem a cota mais folgada entre as suficientes (mais forte: Claude Opus 5.5) (Evidência forte)
- Palpite da IA (Gemini Helium): a evidência a coloca abaixo da mais forte nesta etapa; confira antes de usar
- Alternativas: Claude Sonnet 5.5, Gemini 4 Carbon, Gemini 4 Hydrogen
- Placares: LiveBench 2.0 · Design: Claude Opus 5.5 84.5, Gemini 4 Neon 81.7, Claude Sonnet 5.5 81.3 | Reference-Based Design: Claude Opus 5.5 1843 (max), Claude Sonnet 5.5 1825 (xhigh), Gemini 4 Carbon 1807 (high) | WebDev Arena: Claude Opus 5.5 1819 (max), Claude Sonnet 5.5 1771 (xhigh), Gemini 4 Neon 1759 (xhigh)

## [ ] Etapa 10: Empacotamento PWA + Capacitor, notificações nativas e documentação final
- Situação: Não iniciada
- Depende de: etapa 3, etapa 8, etapa 9
- Objetivo: Configurar manifest/service worker PWA para web e projeto Capacitor (WebView) para Android/iOS, conectar os múltiplos lembretes de compromissos às notificações locais nativas, habilitar compartilhamento nativo do resumo de acertos e documentar instalação, deploy e como estender o app com novos módulos.
- Entrega verificável: Build web/PWA e projeto Capacitor prontos, checklist de testes de ponta a ponta e README atualizado.
- Tipo de trabalho: Aplicativos para celular
- Dificuldade: Intermediária
- Onde roda: Agente no repositório
- Modelo recomendado: Gemini 4 Hydrogen
- Motivo: a de menor custo entre as suficientes (mais forte: Gemini 4 Neon) (Evidência limitada)
- Palpite da IA (Gemini Helium): a evidência não confirma nem contradiz (poucas medições)
- Placares: Android Bench 2.0 · Taxa de aprovação: Gemini 4 Neon 33.3 (xhigh), Gemini 4 Hydrogen 28.7 (xhigh)
- Avisos: Sem medição comparável: Gemini 4 Carbon, Gemini Helium, Claude Opus 5.5, Claude Sonnet 5.5
