# Hosting NEXUS

How to run a match for people on the same Wi-Fi or wired network. For the game itself, see the [README](../README.md).

## Start and stop

| Do this | What happens |
|---|---|
| Double-click `start-nexus.bat` | Finds Docker (offers to install it), starts it, builds the game, and shows the links |
| Press **S** in that window, or double-click `stop-nexus.bat` | Saves everyone and stops |
| Press **K**, or close the window | The game keeps running |

The first start needs the internet. Later starts take well under a minute.

## Links

| Link | Who it is for |
|---|---|
| `http://192.168.x.x:4173` | Friends. Share this one |
| `http://localhost:4173` | You, to play on the hosting computer |
| `http://localhost:4173/#host=...` | You, to open the control room. **Anyone with this link can control the match** |

The friends' address can change when your router gives the computer a new one. Run `start-nexus.bat` again to see the current one.

The host key is made on the first start and stays the same. To replace it:

```powershell
docker compose exec -T game rm /data/host-key.txt
```
```powershell
docker compose restart
```

Then run `start-nexus.bat` to see the new link.

## If friends cannot connect

1. They must be on the same Wi-Fi, not mobile data. Many guest, college and hotel networks stop devices from seeing each other. A phone hotspot is a good way round that.
2. Windows Firewall may be blocking the game. Open **Allow an app through Windows Firewall** and allow **Docker Desktop Backend** for your type of network.
3. If the start window shows an address that does not look like your Wi-Fi address, turn off any VPN and start again.
4. Friends need a computer with a keyboard and a recent Chrome or Edge.

## Other settings

Use another port (each port has its own player logins in the browser):

```powershell
$env:NEXUS_PORT = "5000"; .\start-nexus.bat
```

On macOS or Linux, or without the script, set `NEXUS_LINKS` to the address friends should see:

```sh
NEXUS_LINKS=http://192.168.1.50:4173 docker compose up -d --build --wait
docker compose exec -T game cat /data/host-key.txt
```

Then open `http://localhost:4173/#host=` followed by the key.

## Saves

Players, money and the shared operation live in a Docker volume called `nexus_saves`. They survive restarts and updates.

Back up (stop the game first):

```powershell
docker compose cp game:/data ./backup
```

The backup contains the host key, so keep it private. **Delete everything and start over. This cannot be undone:**

```powershell
docker compose down --volumes
```

A player is recognised by their browser. Clearing its site data, or switching computers, makes a new player.

## Safety

- Meant for a network you trust. There are no passwords and traffic is not encrypted, so do not open the port to the internet.
- The container runs without administrator rights, cannot change its own files, and may use at most 512 MB of memory.
- Without Docker (`npm run host`) there is no key. Only a browser on the hosting computer can host.
