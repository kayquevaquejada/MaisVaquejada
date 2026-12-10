# Regras de Build iOS & Lições Aprendidas (+Vaquejada)

Este arquivo documenta regras críticas para evitar quebras no build e na abertura do app iOS.

## Baseline Estável (Travada)
- **Tag Git:** `v1.3.1-build71` (commit `7a9e6f0`, versão `1.3.1`, build `71`).
- Sempre use essa tag como ponto de restauração seguro caso futuras alterações nativas quebrem o iOS.

## Regras Obrigatórias para iOS / Codemagic
1. **Não alterar `xcode: latest` para `xcode: "27.0"` no `codemagic.yaml`** enquanto o projeto usar `@capacitor/ios` 8.x sem adoção de `UIScene` (`SceneDelegate.swift` + `UIApplicationSceneManifest` no `Info.plist`).
   - O SDK do iOS 27 (`xcode: "27.0"`) encerra o app imediatamente na abertura (`EXC_BREAKPOINT` / `SIGTRAP` em `___UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption_block_invoke`).
2. **Manter todas as chaves de privacidade no `ios/App/App/Info.plist`** (`NSMicrophoneUsageDescription`, `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `NSLocationWhenInUseUsageDescription`, `NSLocationAlwaysAndWhenInUseUsageDescription`).
   - A ausência de qualquer chave usada por webview/plugins causa crash imediato por `TCC` (`__TCC_CRASHING_DUE_TO_PRIVACY_VIOLATION__`).
3. **Capacitor Sync em CI/Codemagic:** manter `export CAPACITOR_HOME=$(pwd)/.capacitor` antes de `npx cap sync ios` para evitar erro `EPERM` em `~/Library/Preferences/capacitor/sysconfig.json`.
4. **Diagnóstico de crash iOS:** antes de alterar código JS ou plugins aleatoriamente, verificar o `.ips` mais recente do aparelho (ex.: `Exception Type`, `Termination Reason`, `faultingThread`).

## Regra de Consulta de Auditoria

- Antes de modificar qualquer funcionalidade, **consultar** `docs/BUG_LEDGER.md` e `docs/QUALITY_BASELINE.md`.
- Registrar cada alteração como um novo bug ou atualização de baseline, incluindo causa, correção e passos de teste.
- Não introduzir mudanças sem validar contra a baseline e atualizar o ledger.
