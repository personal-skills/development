#!/bin/sh
# One-time setup: run Abould Autopilot as an always-on local service (starts at login, restarts if it crashes).
# macOS -> launchd agent; Linux -> systemd user service. Nothing runs in the cloud.
# Usage: sh scripts/install-service.sh [path/to/autopilot.yaml]   |   sh scripts/install-service.sh --uninstall
set -e

root="$(cd "$(dirname "$0")/.." && pwd)"
cfg="${1:-$root/autopilot.yaml}"
node_bin="$(command -v node || true)"
label="com.abould.autopilot"

if [ "$1" = "--uninstall" ]; then
  if [ "$(uname)" = "Darwin" ]; then
    launchctl unload "$HOME/Library/LaunchAgents/$label.plist" 2>/dev/null || true
    rm -f "$HOME/Library/LaunchAgents/$label.plist"
  else
    systemctl --user disable --now abould-autopilot.service 2>/dev/null || true
    rm -f "$HOME/.config/systemd/user/abould-autopilot.service"
  fi
  echo "Autopilot service removed."
  exit 0
fi

[ -n "$node_bin" ] || { echo "Node 22.6+ is required (install it first)."; exit 1; }
[ -f "$cfg" ] || { cp "$root/autopilot.yaml.example" "$cfg"; echo "Created $cfg from the example. Edit it, then run this again."; exit 0; }
mkdir -p "$root/inbox" "$root/runs"

# PATH for the service: node, claude, python3, git, flutter, docker as found now.
svc_path="$(dirname "$node_bin")"
for b in claude python3 git flutter docker adb pdftotext pandoc; do
  p="$(command -v "$b" 2>/dev/null || true)"; [ -n "$p" ] && svc_path="$svc_path:$(dirname "$p")"
done
svc_path="$svc_path:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"

if [ "$(uname)" = "Darwin" ]; then
  plist="$HOME/Library/LaunchAgents/$label.plist"
  mkdir -p "$HOME/Library/LaunchAgents"
  cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array>
    <string>$node_bin</string><string>--no-warnings</string><string>--experimental-strip-types</string>
    <string>$root/src/daemon.ts</string><string>--config</string><string>$cfg</string><string>--board</string>
  </array>
  <key>WorkingDirectory</key><string>$root</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$svc_path</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$root/inbox/service.out.log</string>
  <key>StandardErrorPath</key><string>$root/inbox/service.err.log</string>
</dict></plist>
EOF
  launchctl unload "$plist" 2>/dev/null || true
  launchctl load "$plist"
  echo "Installed launchd service $label."
else
  unit="$HOME/.config/systemd/user/abould-autopilot.service"
  mkdir -p "$(dirname "$unit")"
  cat > "$unit" <<EOF
[Unit]
Description=Abould Autopilot local automation

[Service]
WorkingDirectory=$root
Environment=PATH=$svc_path
ExecStart=$node_bin --no-warnings --experimental-strip-types $root/src/daemon.ts --config $cfg --board
Restart=always
RestartSec=10

[Install]
WantedBy=default.target
EOF
  systemctl --user daemon-reload
  systemctl --user enable --now abould-autopilot.service
  echo "Installed systemd user service abould-autopilot."
fi

echo "Drop a PRD into $root/inbox to start a run. Board: http://127.0.0.1:3400  Log: $root/inbox/daemon.log"
echo "API keys: put them in the .env the config points to (env_file) before or when a run asks."
