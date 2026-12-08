# Welldone OS

App de gestão da Welldone Media (orçamento, demanda, agenda, nota fiscal, pagamento, financeiro).
Site estático: `index.html` + `cloud.js` (login e sincronização via Firebase). Sem build.

- **Site:** https://welldone-aplication.github.io/welldone-os/ (GitHub Pages, branch `main`, pasta raiz). Cada commit na `main` publica em 1 a 2 minutos.
- **Firebase:** projeto `welldone-os` (conta sistemawelldone@gmail.com), plano gratuito (Spark).

## Como a nuvem funciona
- **Login por nome de usuário e senha**, na tela de entrada do próprio app. Ninguém precisa de e-mail de verdade: por baixo, o usuário `mateus` é a conta `mateus@welldone-os.firebaseapp.com` do Firebase Authentication.
- **Quem pode entrar é decidido pelo gestor, dentro do app** (tela Acesso). O Firebase aceita criar contas, mas uma conta só lê os dados se um gestor a liberou.
- **Dados:** Firestore em São Paulo (`southamerica-east1`):
  - `welldone/estado`: o estado inteiro do app.
  - `acessos/{uid}`: uma conta liberada (login, perfil). Só gestor cria, muda e apaga.
  - `logins/{usuario}`: qual conta vale para aquele usuário (muda quando o gestor redefine a senha).
- **Regras:** `firestore.rules` (cópia do que está publicado).
- **Sincronização:** ao entrar, o app carrega da nuvem; cada alteração é salva após ~1 s; ao voltar para a aba, busca o que mudou em outro aparelho.
- **Sessão:** a pessoa continua logada naquele navegador até clicar em Sair (Minha conta).

Sem a `apiKey` em `firebase-config.js`, o app roda em modo local (dados só no navegador).

## Dar e tirar acesso (tudo pelo app, na tela Acesso)
- **Pessoa nova:** Novo usuário > nome, usuário, perfil e senha inicial (mínimo 6 caracteres). O gestor passa usuário e senha para a pessoa.
- **Quem já está na lista sem acesso:** Criar acesso.
- **Esqueceu a senha:** Redefinir senha. Gera uma senha nova; a pessoa troca no primeiro acesso.
- **Trocar a própria senha:** Minha conta > Trocar senha.
- **Tirar o acesso:** Excluir.

O primeiro gestor (`mateus`) foi criado à mão no console: a conta em Authentication e o documento `acessos/{uid}` com `perfil: "gestor"`. Se todos os gestores perderem a senha, é por ali que se recupera.

## Limites desta fase de teste
- As permissões por perfil (gestor, assistente, editor) escondem telas, mas não protegem dados: quem tem login da nuvem recebe o estado completo. Para o uso real, separar dados por perfil nas regras.
- O documento do Firestore tem limite de 1 MB. Logo e imagens grandes em base64 ocupam esse espaço; arquivos de verdade vão para o Storage (próxima etapa).
- Edição simultânea: vale a última gravação.
- Sem servidor, o app não consegue mudar a senha de outra pessoa nem apagar a conta dela no Firebase. Redefinir senha cria uma conta nova por baixo e a antiga fica sem acesso (sobra em Authentication, sem ler nada).
