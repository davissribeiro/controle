# Controle — Aplicativo Pessoal Modular

Aplicativo pessoal *offline-first* (local-first) para web, PWA e WebView mobile (Android/iOS via Capacitor), com sincronização opcional em nuvem via Conta Google. O projeto inicia **100% limpo** (sem dados pessoais embutidos no código) e traz assistentes de importação e backup dentro da própria interface.

---

## Principais módulos e funcionalidades

1. **Notas (`/notas`)**
   - Anotações rápidas em **Texto livre** ou **Tópicos** (com marcação/checkbox opcional, reordenação simples e fixação no topo).
   - **Listas automáticas no texto livre:** linhas iniciadas por `-`, `–`, `. `, `•` ou `*` são identificadas e renderizadas como lista (com continuação automática ao pressionar `Enter`).
   - **Links clicáveis:** detecção automática de URLs (`https://`, `http://`, `www.`) com abertura segura no navegador ou via `@capacitor/browser` no Android.
   - **Subaba Privadas:** protegida com o **mesmo PIN numérico ou padrão gráfico 3×3** do Financeiro, com bloqueio automático ao sair da aba ou minimizar o app e busca totalmente isolada das notas comuns.

2. **Saúde (`/saude`)**
   - Registro diário com peso (+ observação), horário de sono `h-h` atravessando a meia-noite (+ observação), 4 refeições diárias com marcação de **"Pulei"** e exercício físico ou **"Descanso"**.
   - Gráficos de evolução de **peso** e **horas de sono**, além de estatísticas gerais (dias que pulou cada refeição, média semanal de exercícios, sequências e atividades mais frequentes).

3. **Compromissos (`/compromissos`)**
   - Visão em **calendário mensal** e lista de próximos compromissos com título, data, hora e observações.
   - **Múltiplos lembretes configuráveis por compromisso** (ex.: *no dia anterior às Xh*, *Xh antes*, *X min antes*, *X dias antes*, *na hora*).
   - Agendamento automático via Web Notifications (navegador) ou **Capacitor Local Notifications** (em segundo plano no Android/iOS).

4. **Financeiro (`/financeiro`)**
   - **Gastos do mês:** lançamento por categorias predefinidas ou personalizadas livremente, com observação opcional e opção de parcelamento.
   - **Contas pessoais:** contas fixas com dia de vencimento e **reset mensal automático** das marcações de pago.
   - **Recorrentes:** assinaturas mensais, trimestrais e anuais com projeção do impacto mensal.
   - **Acertos familiares:** abas configuráveis por pessoa (ex.: Pais, Irmã), janela flexível de acerto (ex.: dias 08–10), auxílio opcional, lançamentos `+/-`, **compartilhamento nativo/Web/cópia do resumo mensal**, **rolagem automática e idempotente de parcelas (`xN` → `x(N-1)`)** para o mês seguinte e integração com Contas Pessoais.
   - **Investimentos e patrimônio:** snapshots mensais por grupos (*Reserva*, *Investido*, *Fluxo de caixa*, *Apostas* ou customizados), protegidos por **PIN numérico ou padrão gráfico 3×3** obrigatório no primeiro acesso (armazenado via hash PBKDF2-SHA256 com *salt* e bloqueio automático ao sair da aba).
   - **Estatísticas:** evolução de gastos, comparativo mês a mês, média por categoria, evolução patrimonial (mediante desbloqueio do PIN/padrão) e exportação em **Markdown limpo** pronta para análise externa com IA.

5. **Importação, Backup e Nuvem (`/dados` e `/configuracoes`)**
   - Importadores tolerantes de `.txt` para o histórico de **Saúde** e **Financeiro** com pré-visualização editável e deduplicação.
   - Exportação e restauração completa em JSON local (incluindo Notas).
   - Backup automático e sincronização bidirecional entre dispositivos com **Conta Google** (opcional — o app funciona integralmente offline sem conta).

---

## Como rodar localmente

Pré-requisitos: **Node.js >= 22** (ou **Bun >= 1.2**).

```bash
# 1. Instalar dependências
bun install

# 2. Subir em modo desenvolvimento (Vite)
bun run dev

# 3. Rodar validação de tipos e testes automatizados
bun run typecheck
bun run test

# 4. Gerar build de produção e testar o servidor SPA local
bun run build
npm start
```

O servidor local sobe em `http://localhost:8080` com fallback SPA e endpoint de saúde em `/healthz`.

---

## Uso como PWA (Web / Celular)

O projeto inclui `public/manifest.webmanifest`, ícones dedicados (`192x192`, `512x512`, `maskable` e `apple-touch-icon`) e Service Worker offline (`public/sw.js`).

- **Android (Chrome/Edge):** abra a URL do app e selecione **Instalar aplicativo** / **Adicionar à tela inicial**.
- **iOS (Safari):** toque em **Compartilhar → Adicionar à Tela de Início**.
- **Desktop (Chrome/Edge):** clique no ícone de instalação na barra de endereço.

---

## Empacotamento WebView Android / iOS (Capacitor)

A configuração nativa fica em [`capacitor.config.ts`](capacitor.config.ts) (`appId: com.davissribeiro.controle`, `webDir: dist`).

```bash
# Gerar build web atualizado
bun run build

# Criar os projetos nativos (apenas na primeira vez, no computador com Android Studio / Xcode)
npx cap add android
npx cap add ios

# Sincronizar build web e plugins (LocalNotifications + Share) com Android/iOS
bun run cap:sync

# Abrir no Android Studio ou Xcode para gerar APK/AAB ou rodar no simulador
bun run cap:android
bun run cap:ios
```

### Permissões recomendadas no Android (`AndroidManifest.xml`)

Após rodar `npx cap add android`, garanta que `android/app/src/main/AndroidManifest.xml` contenha as permissões usadas pelo `@capacitor/local-notifications` para disparar lembretes mesmo com o app fechado:

```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
```

---

## Extensibilidade — Como adicionar novos módulos

Toda a navegação, rotas, página inicial e preferências de ativação/desativação são orientadas pelo `ModuleRegistry` (`src/core/modules/registry.ts`).

Consulte o passo a passo completo em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md#5-como-adicionar-um-novo-módulo-no-futuro).

---

## Checklist de testes ponta a ponta (E2E)

Execute esta validação manual após grandes alterações ou antes de gerar uma nova versão mobile:

- [ ] **Início limpo:** abrir o app sem dados prévios e confirmar que não há registros pessoais pré-carregados; verificar estados vazios com atalhos para criar e importar.
- [ ] **Notas:** confirmar que **Notas** aparece em primeiro lugar (antes de **Saúde**); criar uma nota em texto livre usando `- ` e `. ` para listas + um link `https://`, criar uma nota em **Tópicos** com itens marcáveis e validar a subaba **Privadas** com o mesmo PIN/padrão do Financeiro (com bloqueio automático ao sair).
- [ ] **Saúde:** registrar um dia com peso, sono atravessando a meia-noite (`01:30-09:20`), refeições (incluindo pelo menos uma marcada como *Pulei*) e exercício/descanso; verificar gráficos de peso/sono e contadores estatísticos.
- [ ] **Compromissos:** criar um compromisso com observação e 2+ lembretes (*dia anterior às 20:00* + *1h antes*); conferir exibição no calendário mensal, na lista *Próximos* e solicitação de permissão de notificações (Web ou Capacitor).
- [ ] **Financeiro — Gastos & Categorias:** criar gasto em categoria predefinida e em categoria customizada nova; confirmar filtros e soma mensal.
- [ ] **Financeiro — Contas & Recorrentes:** marcar uma conta como paga no mês atual, avançar para o mês seguinte e confirmar que o checkbox reiniciou automaticamente para desmarcado.
- [ ] **Financeiro — Acertos:** cadastrar pessoa com janela flexível (ex.: dias 08–10), lançar item parcelado (`x3`), avançar para o mês seguinte e confirmar a rolagem automática como `x2`; testar o botão **Enviar / Compartilhar** no modal de resumo.
- [ ] **Financeiro — Investimentos:** acessar a aba pela primeira vez, criar PIN ou padrão 3×3, cadastrar snapshot patrimonial, sair da aba e voltar confirmando que o bloqueio foi reativado.
- [ ] **Financeiro — Estatísticas:** validar comparativo mensal, média por categoria, desbloqueio do gráfico de patrimônio e cópia do Markdown limpo.
- [ ] **Importadores & Backup:** testar importação via arquivo `.txt` sintético na aba Saúde e Financeiro em `/dados`, exportar JSON completo e restaurar em outra sessão.
- [ ] **Nuvem & PWA/WebView:** conectar Conta Google na URL publicada, criar/editar um item, abrir em outro navegador ou dispositivo e confirmar sincronização automática; testar carregamento da casca offline após recarregar com rede desligada.
