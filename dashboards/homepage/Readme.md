# Homepage dashboard rebuild guide

## Live deployment

| Item | Current value |
|---|---|
| LXC | CT `112` / `homepage` |
| Internal IP | `192.168.1.114` |
| Install method | Community Scripts: Homepage |
| Internal URL | `http://192.168.1.114:3000` |
| Public URL | `https://liftlab.dev` |
| Config path | `/opt/dashboards/homepage/config` |
| Timezone | `Asia/Ho_Chi_Minh` |
| Proxy | Caddy on CT `201` proxies `liftlab.dev` to `http://192.168.1.114:3000` |

## Files in this repo

```text
dashboards/homepage/settings.yaml
dashboards/homepage/services.yaml
dashboards/homepage/widgets.yaml
dashboards/homepage/bookmarks.yaml
dashboards/homepage/docker.yaml
dashboards/homepage/kubernetes.yaml
dashboards/homepage/.env.example
```

These files are secret-safe templates for the live `/opt/dashboards/homepage/config` directory. Real tokens/passwords stay only in the live Homepage environment or local secret files.

No custom Homepage JavaScript widgets or custom PVE metrics services are required. PVE host monitoring/history/alerts should be handled by Beszel. Finder is exposed through Cloudflare Tunnel + Access and linked from Services group. Glances is used for live top-row Proxmox host CPU package temperature, uptime, and NVMe temperature widgets, and is kept as a lightweight Infrastructure link/monitor for live Proxmox host metrics.

## Restore / update config

From a machine with the repo and SSH/root access to the Homepage LXC/PVE host, copy the config files into the live config directory:

```bash
mkdir -p /opt/dashboards/homepage/config
cp dashboards/homepage/settings.yaml /opt/dashboards/homepage/config/settings.yaml
cp dashboards/homepage/services.yaml /opt/dashboards/homepage/config/services.yaml
cp dashboards/homepage/widgets.yaml /opt/dashboards/homepage/config/widgets.yaml
cp dashboards/homepage/bookmarks.yaml /opt/dashboards/homepage/config/bookmarks.yaml
cp dashboards/homepage/docker.yaml /opt/dashboards/homepage/config/docker.yaml
cp dashboards/homepage/kubernetes.yaml /opt/dashboards/homepage/config/kubernetes.yaml
```

Then reload/restart Homepage using the live install method. For community-scripts installs, inspect the service name first:

```bash
systemctl list-units --type=service | grep -i homepage
systemctl restart homepage || systemctl restart homepage.service
systemctl status homepage --no-pager --lines=50
```

If Homepage was deployed with Docker instead, restart the container/stack instead of using systemd.

## PVE monitoring

Use Beszel as the single source of truth for Proxmox host monitoring, history, and alerts. Homepage keeps Beszel as a normal service link/monitor card in `services.yaml`. OpenViking is the active knowledge/memory service:

```yaml
- Beszel:
    icon: beszel.png
    href: https://beszel.liftlab.dev
    siteMonitor: http://192.168.1.115:8090
    description: Proxmox monitoring
```

Glances is available for live host metrics from the Proxmox shell and is exposed through the Cloudflare Tunnel at `https://glances.liftlab.dev`. Homepage keeps it in the `Infrastructure` group as a simple service card with the internal `siteMonitor` endpoint:

```yaml
- Glances:
    icon: glances.png
    href: https://glances.liftlab.dev
    siteMonitor: http://192.168.1.101:61208
    description: Live Proxmox host metrics
```

Top-row live PVE widgets use Glances **5** (`version: 5` in `widgets.yaml`). `PVE Main` shows CPU temperature and uptime; `PVE NVMe` includes the `Composite` temperature sensor from `http://192.168.1.101:61208/api/5/sensors`. Existing Homepage info-widget matching includes default CPU core labels alongside the configured label. Use Beszel for history/alerts and Glances for live process/host details.

Homepage 2.9.1 needs `patches/glances-v5.patch`: Glances 5 wraps sensor/filesystem lists in `data` and returns uptime as `{seconds}`. Apply this small API-route patch after a Homepage source update, until upstream supports those shapes. No extra proxy/service is used. On CT112, current source/config root is `/opt/homepage`:

```bash
cd /opt/homepage
# Copy patches/ from this repository to /root/homepage-glances-patches first.
git apply --check /root/homepage-glances-patches/glances-v5.patch
git apply /root/homepage-glances-patches/glances-v5.patch
node /root/homepage-glances-patches/glances-v5.test.cjs
pnpm build
systemctl restart homepage
```

Temporarily allocate 4 GB RAM during the build, then restore 2 GB. If `git` is not installed, use `patch -p1 --dry-run` then `patch -p1` with the patch on stdin. Do not apply twice. Verify both `/api/widgets/glances?index=2&version=5&cputemp=true&uptime=true` and `index=3` return sensor arrays and a string uptime. Glances health is `/healthz` or `/status`; `/api/5/status` does not exist.

## Environment variables / secrets

Homepage only substitutes environment variables that start with `HOMEPAGE_VAR_` or `HOMEPAGE_FILE_`.

Start from:

```text
dashboards/homepage/.env.example
```

Required variables:

| Variable | Used by | Notes |
|---|---|---|
| `TZ` | app runtime | `Asia/Ho_Chi_Minh` |
| `HOMEPAGE_ALLOWED_HOSTS` | app runtime | Include `liftlab.dev` and internal host/port |
| `HOMEPAGE_VAR_PROXMOXVE_URL` | Proxmox widget | Internal Proxmox URL |
| `HOMEPAGE_VAR_PROXMOXVE_USERNAME` | Proxmox widget | Token id, e.g. `api-ro@pam!homepage` |
| `HOMEPAGE_VAR_PROXMOXVE_TOKEN` | Proxmox widget | Token secret only |
| `HOMEPAGE_VAR_PROXMOXBACKUP_URL` | PBS widget | Internal PBS URL |
| `HOMEPAGE_VAR_PROXMOXBACKUP_USERNAME` | PBS widget | Token id |
| `HOMEPAGE_VAR_PROXMOXBACKUP_TOKEN` | PBS widget | Token secret only |
| `HOMEPAGE_VAR_JELLYFIN_URL` | Jellyfin widget | Public/internal Jellyfin base URL |
| `HOMEPAGE_VAR_JELLYFIN_KEY` | Jellyfin widget | Jellyfin API key |
| `HOMEPAGE_VAR_JELLYSEERR_KEY` | Seerr/Jellyseerr widget | Jellyseerr API key |
| `HOMEPAGE_VAR_SPEEDTEST_URL` | Speedtest widget | Internal Speedtest Tracker base URL |
| `HOMEPAGE_VAR_SPEEDTEST_API_TOKEN` | Speedtest widget | Required for widget version 2 |
| `HOMEPAGE_VAR_QBIT_URL` | qBittorrent widget | Internal qBittorrent WebUI URL |
| `HOMEPAGE_VAR_QBIT_USERNAME` | qBittorrent widget | WebUI username |
| `HOMEPAGE_VAR_QBIT_PASSWORD` | qBittorrent widget | WebUI password |
| `HOMEPAGE_VAR_RADARR_API_KEY` | Radarr widget | Radarr API key |
| `HOMEPAGE_VAR_SONARR_API_KEY` | Sonarr widget | Sonarr API key |
| `HOMEPAGE_VAR_PROWLARR_API_KEY` | Prowlarr widget | Prowlarr API key |
| `HOMEPAGE_VAR_OMNIROUTE_DASHBOARD_TOKEN` | OmniRoute custom API widget | Must match metrics proxy token |

Never commit real values.

## Service groups

Current config groups:

- `Infrastructure`: Proxmox VE, PBS, OmniRoute Usage, Glances
- `Media`: Jellyfin, Jellyseerr, Speedtest Tracker, SyncTube, Immich
- `AI`: OmniRoute, OpenViking, Proxmox MCP Plus
- `Apps`: VaultWarden, n8n, Vexa, Finder, [Stirling-PDF](https://ilovepdf.liftlab.dev) (PDF tools and page-to-image conversion)
- `Ops`: Dockge, Beszel, Glances, Release Watcher, ESP32 Manager
- `Arr-suite`: Radarr, Sonarr, Prowlarr, qBittorrent, Bazarr, Tdarr, FlareSolverr, Wizarr

## Public routing

Repo Caddy config already contains the root dashboard route:

```caddyfile
liftlab.dev {
    reverse_proxy http://192.168.1.114:3000
}
```

Keep Homepage public exposure on Caddy only unless you intentionally switch to Cloudflare Tunnel using the `expose-service-public` skill.

## Validation checklist

After updates:

```bash
# YAML syntax
python3 - <<'PY'
import yaml, pathlib
for p in pathlib.Path('homepage').glob('*.yaml'):
    yaml.safe_load(p.read_text())
    print('ok', p)
PY

# Internal service
curl -I http://192.168.1.114:3000

# Public route
curl -I https://liftlab.dev
```

In the UI, verify:

- Infrastructure widgets load without leaking credentials.
- Beszel opens and shows Proxmox monitoring/history.
- Media and Arr service links open correctly.
- qBittorrent still only uses VPN-bound torrent traffic.
- Services with no public auth are not newly exposed.
