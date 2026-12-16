# Orbit Profiles v3.0 — Plataforma de Navegadores Multiperfis & Projetos

Aplicativo desktop multiplataforma (**Linux & Windows**) construído com **Electron + React + TypeScript + Tailwind CSS**, inspirado no design **Google Material 3 / Google Chrome**, com suporte completo a **Supabase** para login, sincronização em equipe e backups criptografados em nuvem.

## Principais Recursos

- **Projetos & Perfis 100% Isolados**: Cada perfil abre uma instância real do Google Chrome / Chromium / Edge / Brave com `--user-data-dir` próprio (contas Google, cookies, favoritos e extensões totalmente separados).
- **Dashboard & Paleta Rápida (`Ctrl+K`)**: Visão geral com KPIs, acesso rápido, saúde dos backups, espaço em disco por projeto e histórico de atividades.
- **Multilogin Profissional**:
  - Pool de proxies reutilizáveis (`HTTP`, `HTTPS`, `SOCKS5`) com teste de latência, detecção automática de IP/cidade/país e sincronização de fuso horário (`TZ`).
  - Suporte automático a proxies autenticados (usuário e senha).
  - Proteção contra vazamento WebRTC, User-Agent customizado, idioma e extensões padrão por projeto.
- **Cofre de Contas & 2FA (TOTP)**: Salve credenciais e gere códigos 2FA de 6 dígitos em tempo real com cópia em 1 clique.
- **Backups Criptografados & Nuvem**:
  - Exportação/importação portátil (`.orbit.zip` ou `.orbit.enc` com criptografia **AES-256-GCM**).
  - Limpeza de cache com 1 clique mantendo logins intactos + ações em lote.
  - Sincronização com **Supabase (Auth + Postgres + Storage + Trava de Sessão)** ou **Amazon S3 / Cloudflare R2 / HTTP**.
- **Segurança Local & Produtividade**: Bloqueio por PIN/Senha Mestra e ícone na bandeja do sistema (System Tray).

## Como Executar e Compilar

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento (hot-reload)
npm run dev

# Compilar e abrir o app
npm start

# Gerar build Linux e instalar no usuário (~/.local/opt/orbit-profiles)
npm run install:local

# Gerar instalador Windows (.exe NSIS + Portable)
npm run package:win
```

## Configuração do Supabase (Cloud & Login)

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No painel do Supabase, abra **SQL Editor** e execute o arquivo [`supabase/migrations/001_orbit_schema.sql`](supabase/migrations/001_orbit_schema.sql).
3. Em **Project Settings → API**, copie:
   - **Project URL**
   - **Anon / Publishable Key**
4. Abra o **Orbit Profiles**, clique em **Conectar Supabase** no canto inferior esquerdo, cole as credenciais e crie sua conta ou faça login!

## Releases Automáticas (GitHub Actions)

O workflow [`.github/workflows/release.yml`](.github/workflows/release.yml) gera automaticamente os instaladores de **Windows (`.exe`)** e **Linux (`.AppImage` e `.deb`)** sempre que uma tag `v*` (ex.: `v3.0.0`) for enviada ao GitHub.
