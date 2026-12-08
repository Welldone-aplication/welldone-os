# Welldone OS

App de gestão da Welldone Media (orçamento, demanda, agenda, nota fiscal, pagamento, financeiro).
Site estático: `index.html` + `cloud.js` (login e sincronização via Firebase). Sem build.

- **Site:** https://welldone-aplication.github.io/welldone-os/ (GitHub Pages, branch `main`, pasta raiz). Cada commit na `main` publica em 1 a 2 minutos.
- **Firebase:** projeto `welldone-os` (conta sistemawelldone@gmail.com), plano gratuito (Spark).

## Como a nuvem funciona
- **Login:** Authentication por e-mail e senha. O cadastro pelo site está desativado: só entram as contas criadas no console (Authentication > Usuários > Adicionar usuário).
- **Dados:** Firestore em São Paulo (`southamerica-east1`). O estado inteiro do app fica no documento `welldone/estado`.
- **Regras:** `firestore.rules` (cópia do que está publicado). Só usuários logados leem e gravam `welldone/*`; todo o resto é negado.
- **Sincronização:** ao abrir, o app carrega da nuvem; cada alteração é salva após ~1 s; ao voltar para a aba, busca o que mudou em outro aparelho.

Sem a `apiKey` em `firebase-config.js`, o app roda em modo local (dados só no navegador).

## Dar acesso a alguém
Console do Firebase > Authentication > Usuários > Adicionar usuário (e-mail e senha). Para tirar o acesso, desative ou exclua a conta ali.

## Limites desta fase de teste
- As permissões por perfil (gestor, assistente, editor) escondem telas, mas não protegem dados: quem tem login da nuvem recebe o estado completo. Para o uso real, separar dados por perfil nas regras.
- O documento do Firestore tem limite de 1 MB. Logo e imagens grandes em base64 ocupam esse espaço; arquivos de verdade vão para o Storage (próxima etapa).
- Edição simultânea: vale a última gravação.
- O login interno do app (usuário e senha padrão do protótipo) continua existindo depois do login da nuvem; trocar as senhas padrão antes do uso real.
