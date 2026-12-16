# Orbit Profiles

<p align="center">
  <strong>Plataforma profissional de navegadores multiperfis, projetos, proxies, cofre 2FA e backup criptografado em nuvem — inspirada no design Google Material 3.</strong>
</p>

<p align="center">
  <a href="https://github.com/tylaig/orbit-profiles/releases/latest">
    <img src="https://img.shields.io/github/v/release/tylaig/orbit-profiles?color=0B57D0&label=Release&style=for-the-badge" alt="Latest Release" />
  </a>
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=for-the-badge&logo=windows" alt="Windows" />
  <img src="https://img.shields.io/badge/Linux-Fedora%20%2F%20Ubuntu%20%2F%20AppImage-FCC624?style=for-the-badge&logo=linux&logoColor=black" alt="Linux" />
  <img src="https://img.shields.io/badge/Cloud-Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
</p>

---

## O que é o Orbit Profiles?

O **Orbit Profiles** permite gerenciar dezenas ou centenas de contas (Google Ads, Gmail, YouTube Studio, Workspace, Meta Ads, CRMs e painéis de clientes) organizadas por **Projetos**, abrindo cada perfil em uma instância **100% isolada do Google Chrome** (`--user-data-dir` próprio), com cookies, sessões, favoritos, extensões e proxies completamente separados.

### Principais Recursos
- **Organização por Projetos**: Agrupe contas por cliente, equipe ou operação com cores personalizadas, alertas de backup e consumo em disco.
- **Instâncias Reais e Isoladas do Chrome**: Compatível com **Google Chrome**, **Chromium**, **Microsoft Edge** e **Brave**, com detecção automática no Linux e no Windows.
- **Multilogin & Proxies**:
  - Pool de proxies reutilizáveis (**HTTP, HTTPS e SOCKS5**) com suporte automático a usuário/senha.
  - Teste de conexão com detecção de **IP público, cidade, país, latência** e botão **Sincronizar Fuso Horário (`TZ`)**.
  - Proteção contra vazamento **WebRTC**, **User-Agent** customizável, idioma (`--lang`), URLs iniciais e **extensões padrão por projeto**.
- **Cofre de Contas & Autenticador 2FA (TOTP)**: Salve logins/senhas por perfil e gere códigos 2FA de 6 dígitos em tempo real (padrão Google Authenticator) com cópia em 1 clique.
- **Backup Portátil & Nuvem (Supabase / S3 / Cloudflare R2)**:
  - Exportação de perfis ou projetos completos em `.orbit.zip` ou `.orbit.enc` (**criptografia AES-256-GCM**).
  - **Backup automático ao fechar o navegador** e **Limpeza de Cache com 1 clique** (libera espaço sem deslogar nenhuma conta).
  - **Sincronização em Equipe via Supabase** com login, Storage privado e **Trava de Sessão em Tempo Real** (impede duas pessoas de abrirem o mesmo perfil simultaneamente).
- **Importar Perfis do Chrome Existentes**: Detecta automaticamente todos os perfis já existentes no seu Google Chrome / Chromium / Edge / Brave (nome, e-mail Google e dados) para importar e sincronizar na nuvem com 1 clique.
- **Equipe & Permissões (RBAC)**: Convide colaboradores por e-mail, controle o acesso por projeto e veja em tempo real via **Supabase Realtime** quem está com qual perfil aberto.
- **Produtividade & Segurança**: Paleta de comandos rápida (`Ctrl+K`), ações em lote, importar/exportar cookies (JSON/Netscape), verificador de atualizações, tema Claro/Escuro, ícone na bandeja do sistema (System Tray) e bloqueio do app por PIN/Senha Mestra.

---

## Download Direto (Releases)

Baixe a versão mais recente diretamente em **[Releases do GitHub](https://github.com/tylaig/orbit-profiles/releases/latest)**:

| Sistema | Arquivo | Recomendado para |
| :--- | :--- | :--- |
| **Windows (Instalador)** | `Orbit Profiles Setup 4.4.0.exe` | Instalação completa com atalho no Menu Iniciar e Área de Trabalho |
| **Windows (Portátil)** | `Orbit Profiles 4.4.0.exe` | Executar direto sem instalar (ideal para pen drive ou teste rápido) |
| **Linux (Universal)** | `Orbit Profiles-4.4.0.AppImage` | Fedora, Ubuntu, Debian, Arch, Mint e derivados |

---

## Guia de Instalação

### Pré-requisito (Windows e Linux)
Tenha o **Google Chrome** (ou Chromium / Edge / Brave) instalado no computador. O Orbit Profiles detecta automaticamente o executável na primeira abertura.

---

### Instalação no Windows (10 / 11)

#### Opção 1 — Instalador (Recomendado)
1. Baixe **`Orbit Profiles Setup 3.0.0.exe`** na página de [Releases](https://github.com/tylaig/orbit-profiles/releases/latest).
2. Dê um duplo clique no arquivo baixado.
   > **Dica (Windows Defender SmartScreen):** Como o instalador ainda não possui certificado pago de assinatura digital, o Windows pode exibir *"O Windows protegeu o computador"*. Clique em **Mais informações** → **Executar assim mesmo**.
3. Escolha a pasta de instalação e clique em **Instalar**.
4. Ao finalizar, abra o **Orbit Profiles** pelo atalho criado na Área de Trabalho ou no Menu Iniciar.

#### Opção 2 — Versão Portátil (sem instalação)
1. Baixe **`Orbit Profiles 3.0.0.exe`**.
2. Coloque o arquivo na pasta que preferir e dê um duplo clique para abrir diretamente.

---

### Instalação no Linux (Fedora, Ubuntu, Debian, Arch, etc.)

#### Opção 1 — AppImage Universal (mais rápido)
1. Baixe **`Orbit Profiles-3.0.0.AppImage`** na página de [Releases](https://github.com/tylaig/orbit-profiles/releases/latest).
2. No terminal, dê permissão de execução e abra:

```bash
chmod +x "Orbit Profiles-3.0.0.AppImage"
./"Orbit Profiles-3.0.0.AppImage"
```

> **Nota para Ubuntu 22.04+ / Fedora:** Se o AppImage solicitar FUSE, instale o pacote `fuse` / `libfuse2` (no Ubuntu: `sudo apt install libfuse2`; no Fedora: `sudo dnf install fuse fuse-libs`) ou use a Opção 2 abaixo.

#### Opção 2 — Compilar e Instalar Nativo no Menu de Aplicativos (Linux)
Requer **Node.js 20+** e **npm**:

```bash
git clone https://github.com/tylaig/orbit-profiles.git
cd orbit-profiles
npm install
npm run install:local
```

Isso compila a aplicação, instala em `~/.local/opt/orbit-profiles`, cria o comando global `orbit-profiles` em `~/.local/bin/` e adiciona o ícone **Orbit Profiles** ao menu de aplicativos do seu sistema (GNOME / KDE).

---

## Primeiros Passos no Aplicativo

1. **Conectar sua Conta na Nuvem (Supabase)**
   - Clique no botão **Conectar Supabase** no canto inferior esquerdo da barra lateral.
   - O aplicativo já vem pré-configurado com o servidor Supabase do projeto — basta ir em **Criar Conta** (ou **Entrar**) com seu e-mail e senha.
   - Clique em **Sincronizar Agora** sempre que quiser puxar/enviar projetos e perfis entre computadores.
2. **Criar um Projeto e Perfis**
   - Clique no ícone de pasta `+` em **Projetos** para criar um projeto (ex.: *Marketing & Google Ads*, *Cliente X*).
   - Clique no botão **+ Novo Perfil**, escolha o projeto, configure (opcionalmente) proxy, URLs iniciais e credenciais/2FA, e clique em **Criar Perfil**.
3. **Abrir o Navegador Isolado**
   - Clique em **Abrir** no cartão do perfil. Uma janela dedicada do Google Chrome será iniciada com sessão completamente isolada.
   - Faça login nas contas Google ou plataformas daquele perfil — tudo ficará salvo separadamente.
4. **Backup Criptografado & Migração**
   - Vá em **Backups & Nuvem**, defina uma **Senha de Criptografia AES-256** (opcional, mas recomendada) e ative **Backup automático ao fechar o Chrome**.
   - Para restaurar um perfil em outro computador, faça login com a mesma conta Supabase ou importe o arquivo `.orbit.zip` / `.orbit.enc`.
5. **Atalhos Úteis**
   - `Ctrl + K`: abre a **Paleta de Comandos Rápidos** para buscar e abrir qualquer perfil ou projeto em 1 segundo.

---

## Self-Hosting (Usar seu próprio Supabase)

Caso queira hospedar o backend na sua própria conta do Supabase:
1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra o **SQL Editor** no painel do Supabase e execute integralmente o arquivo [`supabase/migrations/001_orbit_schema.sql`](supabase/migrations/001_orbit_schema.sql).
3. Em **Project Settings → API**, copie sua **Project URL** e sua **Anon / Publishable Key**.
4. No Orbit Profiles, abra **Conectar Supabase**, cole suas novas credenciais e clique em **Salvar Conexão Supabase**.

---

## Desenvolvimento & Build Local

```bash
# Modo desenvolvimento (Vite hot-reload + Electron)
npm run dev

# Build de produção (Frontend + Electron Main/Preload)
npm run build

# Executar build local
npm start

# Gerar build Linux e instalar localmente
npm run install:local

# Gerar instaladores Windows (.exe NSIS e Portable)
npm run package:win
```

### Estrutura do Projeto
```text
orbit-profiles/
├── electron/
│   ├── main.ts                     # Processo principal Electron, IPC e System Tray
│   ├── preload.ts                  # Bridge segura contextIsolation
│   └── services/
│       ├── database.ts             # Persistência local atômica e detecção de navegadores
│       ├── browserManager.ts       # Lançamento isolado Chrome, proxy, cache e WebRTC
│       ├── backupManager.ts        # Empacotamento .orbit.zip, AES-256-GCM e S3/R2
│       └── supabaseService.ts      # Auth, Postgres Sync, Session Lock e Storage
├── src/
│   ├── components/                 # Interface Google Material 3 (Dashboard, Perfis, Proxies, 2FA...)
│   ├── lib/                        # API adapter, formatadores e gerador TOTP RFC 6238
│   └── types/                      # Contratos TypeScript compartilhados
├── supabase/migrations/            # Migration SQL completa (tabelas, RLS, trigger e Storage)
├── scripts/install-linux.sh        # Instalador local para Linux
└── .github/workflows/release.yml   # Pipeline automática de releases (Windows & Linux)
```

---

## Licença

Distribuído sob a licença **MIT**.
