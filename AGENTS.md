# Regras do projeto

## Acompanhamento do Maestro
- O plano deste projeto e as recomendações de modelo estão em `PLANO_MAESTRO.md`.
- Ao concluir uma etapa do plano, marque a etapa como `[x]` em `PLANO_MAESTRO.md` (e atualize para `Concluída`).
- Sempre que concluir uma etapa (ou quando o usuário perguntar em que ponto estamos), finalize a resposta com este rodapé curto de 2 linhas:
  > **Maestro:** Etapa X concluída (*título*).
  > **Próxima:** Etapa Y (*título*) — **Modelo sugerido:** <modelo de `PLANO_MAESTRO.md`> *(alternativas: ...)*.
- Lembre que quem troca o modelo no menu do Antigravity é o usuário. Não rode o `cli.mjs` de novo em mensagens comuns; consulte novamente apenas se o plano mudar ou se o usuário pedir.

## Versionamento e Release do APK Android
- A cada nova versão com mudanças, incremente sempre `versionCode` (inteiro sequencial) e `versionName` (ex.: `"1.2"`) em `android/app/build.gradle` (e, para manter alinhado, atualize `version` em `package.json` para `<versionName>.0` quando aplicável).
- Após commit e push na branch `main`, crie e envie uma tag anotada `v<versionName>` (ex.: `git tag -a v1.2 -m "Controle v1.2" && git push origin v1.2`) para disparar o workflow `.github/workflows/android-apk.yml` (**Build and Publish Android APK**), que publica a Release no GitHub com o `controle.apk` anexado.
- O app HubIA detecta novas versões comparando o `versionName` instalado no Android com a tag da última Release no GitHub.
- O APK da Release é assinado (`assembleRelease`) com a keystore fixa salva nos GitHub Secrets padronizados (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`; `ANDROID_KEYSTORE_PATH` é gerada no runner) — SHA-256 do certificado: `B7:74:34:1D:A9:BB:B2:54:9B:30:A6:73:C4:71:76:CD:0F:A7:C9:0B:46:3E:68:1E:6D:FF:25:AC:0E:CB:FE:1B`. Backup privado salvo no Google Drive em `Controle/keystore-backup/` (pasta `15CAiaKySJoCb57urP3272z2d1eI5hGFg`). Nunca remova ou sobrescreva esses Secrets, senão o Android rejeitará atualizações por cima.

