#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$HOME/.local/opt/orbit-profiles"

echo "Instalando Orbit Profiles em $DEST..."
rm -rf "$DEST"
mkdir -p "$DEST" "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps" "$HOME/.local/share/icons/hicolor/512x512/apps"

cp -a "$ROOT_DIR/release/linux-unpacked/." "$DEST/"
chmod +x "$DEST/orbit-profiles"
ln -sf "$DEST/orbit-profiles" "$HOME/.local/bin/orbit-profiles"

cp "$ROOT_DIR/build/icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/orbit-profiles.svg"
cp "$ROOT_DIR/build/icon.png" "$HOME/.local/share/icons/hicolor/512x512/apps/orbit-profiles.png"

cat > "$HOME/.local/share/applications/orbit-profiles.desktop" <<'EOF'
[Desktop Entry]
Name=Orbit Profiles
GenericName=Multilogin Browser Manager
Comment=Gerenciador profissional de navegadores multiperfis, projetos, proxies, 2FA e backup em nuvem
Exec=/home/tylaig/.local/opt/orbit-profiles/orbit-profiles %U
Icon=orbit-profiles
Terminal=false
Type=Application
Categories=Network;WebBrowser;
StartupWMClass=orbit-profiles
StartupNotify=false
EOF

update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
gtk-update-icon-cache -f "$HOME/.local/share/icons/hicolor" 2>/dev/null || true

echo "Orbit Profiles instalado com sucesso!"
