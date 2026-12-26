# Mural da Igreja

Sistema web para envio, revisão administrativa e exibição em TV/monitor dos anúncios semanais dos departamentos da igreja.

## Funcionalidades

- Envio e edição de anúncios por departamento, com upload de imagem, opção **Usar apenas a imagem** (tela cheia na TV) e prévia em 16:9 (**Lado a lado** ou **Fundo cheio**).
- Área administrativa protegida por senha (com tela de **Primeiro acesso** quando `ADMIN_PASSWORD` não estiver definida no servidor).
- Fila de avaliação com retorno de ajustes e histórico.
- Fila da TV em lista compacta com reordenação, pausa/ativação por anúncio e opção de ocultar a barra inferior da TV.
- Detecção de telas da TV abertas com botão **Atualizar Modo TV** e controle remoto flutuante no painel do Admin.
- Exportação e importação de backup em `.json`.
- Layout responsivo para celular, tablet, computador e TV.

## Rodando localmente

```bash
npm install
npm run dev
```

O servidor local sobe em `http://localhost:3000` e persiste os dados em `data/mural.json` (ignorado no Git).

### Senha do Administrador (opcional via variável de ambiente)

Copie `.env.example` para `.env` e defina:

```env
ADMIN_PASSWORD=sua-senha-forte
```

Se `ADMIN_PASSWORD` não for definida, o primeiro acesso à área de login do Admin permite criar a senha diretamente na tela (armazenada com hash `scrypt` em `data/admin-auth.json`).

## Publicando no GitHub e Vercel

1. Envie este repositório para o **GitHub**.
2. Na **Vercel**, importe o repositório. As configurações já estão prontas em `vercel.json`:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Observação sobre hospedagem estática (Vercel):
   - Como a Vercel não executa um servidor Node contínuo com disco gravável para `data/mural.json`, os anúncios, imagens e configurações ficam salvos no armazenamento interno do navegador (`IndexedDB` / `localStorage`) e sincronizados em tempo real entre abas do mesmo navegador via `BroadcastChannel`.
   - Use **Departamentos → Exportar/Importar backup (.json)** para levar a programação entre computadores diferentes.
   - Para persistência centralizada entre múltiplos dispositivos e autenticação verificada no servidor, hospede também o servidor Node (`npm run build && npm start`) em um serviço com processo contínuo e disco persistente.
