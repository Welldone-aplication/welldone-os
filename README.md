# Welldone OS

App de gestão da Welldone Media (orçamento, demanda, agenda, nota fiscal, pagamento, financeiro).
Site estático: `index.html` + `cloud.js` (login e sincronização via Firebase). Sem build.

- **Site:** https://welldone-aplication.github.io/welldone-os/ (GitHub Pages, branch `main`, pasta raiz). Cada commit na `main` publica em 1 a 2 minutos.
- **Firebase:** projeto `welldone-os` (conta sistemawelldone@gmail.com), plano gratuito (Spark).

## Como a nuvem funciona
- **Login por nome de usuário**, na tela de entrada do próprio app. O usuário `mateus` entra na conta `mateus@welldone-os.firebaseapp.com` do Firebase Authentication. Ninguém precisa de e-mail de verdade.
- **Quem pode entrar:** só as contas criadas pelo administrador no console (Authentication > Usuários). O cadastro pelo site está desativado.
- **Dados:** Firestore em São Paulo (`southamerica-east1`). O estado inteiro do app fica no documento `welldone/estado`.
- **Regras:** `firestore.rules` (cópia do que está publicado). Só usuários logados leem e gravam `welldone/*`; todo o resto é negado.
- **Sincronização:** ao entrar, o app carrega da nuvem; cada alteração é salva após ~1 s; ao voltar para a aba, busca o que mudou em outro aparelho.
- **Sessão:** a pessoa continua logada naquele navegador até clicar em Sair (Minha conta).

Sem a `apiKey` em `firebase-config.js`, o app roda em modo local (dados só no navegador).

## Dar acesso a alguém
1. No app, o gestor cria a pessoa em Acesso > Novo usuário (nome, usuário e perfil).
2. No console do Firebase > Authentication > Usuários > Adicionar usuário: e-mail `usuario@welldone-os.firebaseapp.com` (o mesmo usuário do passo 1) e uma senha inicial.
3. A pessoa entra com usuário e senha e troca a senha em Minha conta.

Esqueceu a senha: excluir a conta no console e adicionar de novo com outra senha. Tirar o acesso: desativar ou excluir a conta no console.

## Limites desta fase de teste
- As permissões por perfil (gestor, assistente, editor) escondem telas, mas não protegem dados: quem tem login da nuvem recebe o estado completo. Para o uso real, separar dados por perfil nas regras.
- O documento do Firestore tem limite de 1 MB. Logo e imagens grandes em base64 ocupam esse espaço; arquivos de verdade vão para o Storage (próxima etapa).
- Edição simultânea: vale a última gravação.
- Criar o acesso de uma pessoa ainda depende do console do Firebase. Para o gestor fazer tudo de dentro do app é preciso um servidor (próxima etapa).
