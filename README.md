# Welldone OS

App de gestão da Welldone Media (orçamento, demanda, agenda, nota fiscal, pagamento, financeiro).
Site estático: `index.html` + `cloud.js` (login e sincronização via Firebase). Sem build.

## Modo local
Abra `index.html` (ou publique). Sem preencher `firebase-config.js`, tudo fica no navegador, como no protótipo.

## Ligar o Firebase (teste com memória na nuvem)
1. Console do Firebase > criar projeto > **Firestore Database** (modo produção, região `southamerica-east1`).
2. **Authentication** > Método de login > **E-mail/senha**. Crie as contas em Usuários (uma para o Mateus, uma para você). Em Configurações > Ações do usuário, desative a criação de contas novas.
3. **Configurações do projeto** > Seus apps > Web (`</>`) > copie a config para `firebase-config.js`.
4. Em `firestore.rules`, troque os e-mails permitidos e publique as regras (Firestore > Regras, ou `firebase deploy --only firestore:rules`).
5. Em Authentication > Configurações > **Domínios autorizados**, adicione o domínio onde o site vai rodar (ex.: `smk-agency.github.io`).

O estado inteiro do app fica no documento `welldone/estado`. Ao abrir, o app carrega da nuvem; cada alteração é salva após ~1 s; ao voltar para a aba, ele busca mudanças feitas em outro aparelho.

## Publicar
- **GitHub Pages:** Settings > Pages > Source: *GitHub Actions*. Cada push na `main` publica (workflow em `.github/workflows/pages.yml`). Em repositório privado, Pages exige plano pago do GitHub.
- **Firebase Hosting (alternativa, grátis, aceita repositório privado):** `firebase deploy --only hosting`.

## Limites desta fase de teste
- As permissões por perfil (gestor, assistente, editor) escondem telas, mas não protegem dados: quem tem login da nuvem recebe o estado completo. Para o uso real, separar dados por perfil nas regras.
- O documento do Firestore tem limite de 1 MB. Logo e imagens grandes em base64 ocupam esse espaço; arquivos de verdade vão para o Storage (próxima etapa).
- Edição simultânea: vale a última gravação.
