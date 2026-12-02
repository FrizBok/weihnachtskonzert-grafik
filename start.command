#!/bin/bash
# Thommys Weihnachtskonzert – Grafik-Server (macOS, also works on Linux).
# Double-click in Finder. Downloads Node.js once into ./.node-<os>-<arch> if it is missing.
cd "$(dirname "$0")" || exit 1

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux)  os=linux ;;
  *)      os=unbekannt ;;
esac
case "$(uname -m)" in
  arm64|aarch64) arch=arm64 ;;
  x86_64)        arch=x64 ;;
  *)             arch=unbekannt ;;
esac
# One folder per system and processor, so computers sharing this folder via
# cloud sync (NAS, OneDrive) keep their own copy.
NODEDIR=".node-$os-$arch"

node_ok() { "$1" -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >/dev/null 2>&1; }

fehler() {
  echo
  echo "  $1"
  echo "  Bitte Internetverbindung prüfen oder Node.js selbst installieren: https://nodejs.org"
  echo
  read -r -p "  Enter zum Schließen ..." _
  exit 1
}

installiere_node() {
  [ "$os" != unbekannt ] || fehler "Dieses Betriebssystem wird nicht unterstützt."
  [ "$arch" != unbekannt ] || fehler "Prozessor $(uname -m) wird nicht unterstützt."

  echo
  echo "  Node.js fehlt und wird jetzt einmalig heruntergeladen."
  echo "  Das dauert je nach Internet ein bis zwei Minuten."
  echo

  # index.tab: column 1 = version, column 10 = LTS name ("-" if not LTS); newest first
  version=$(curl -fsSL https://nodejs.org/dist/index.tab | awk -F'\t' '!v && NR>1 && $10!="-" {v=$1} END {print v}') \
    || fehler "Node.js-Versionsliste konnte nicht geladen werden."
  [ -n "$version" ] || fehler "Keine Node.js-LTS-Version gefunden."

  name="node-$version-$os-$arch"
  basis="https://nodejs.org/dist/$version"
  tmp=$(mktemp -d) || fehler "Temporärer Ordner konnte nicht angelegt werden."
  trap 'rm -rf "$tmp"' EXIT

  echo "  Lade Node.js $version ($os-$arch) herunter ..."
  curl -fSL --progress-bar "$basis/$name.tar.gz" -o "$tmp/$name.tar.gz" || fehler "Download fehlgeschlagen."

  echo "  Prüfe Prüfsumme ..."
  erwartet=$(curl -fsSL "$basis/SHASUMS256.txt" | awk -v f="$name.tar.gz" '$2==f {print $1}')
  if command -v shasum >/dev/null 2>&1; then ist=$(shasum -a 256 "$tmp/$name.tar.gz" | awk '{print $1}')
  else ist=$(sha256sum "$tmp/$name.tar.gz" | awk '{print $1}'); fi
  [ -n "$erwartet" ] && [ "$erwartet" = "$ist" ] || fehler "Prüfsumme stimmt nicht – Download beschädigt."

  echo "  Entpacke ..."
  tar -xzf "$tmp/$name.tar.gz" -C "$tmp" || fehler "Entpacken fehlgeschlagen."
  rm -rf "$NODEDIR"
  mv "$tmp/$name" "$NODEDIR" || fehler "Node.js konnte nicht abgelegt werden."
  echo "  Node.js $version ist bereit."
}

# 1) installed Node.js, 2) previously downloaded copy, 3) download now
if command -v node >/dev/null 2>&1 && node_ok node; then
  NODE=node
elif [ -x "$NODEDIR/bin/node" ] && node_ok "$NODEDIR/bin/node"; then
  NODE="./$NODEDIR/bin/node"
else
  installiere_node
  NODE="./$NODEDIR/bin/node"
fi

OPEN_BROWSER=1 "$NODE" server.js
