#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
umask 077
python3 - "$@" <<'PY'
from pathlib import Path
import re,sys,ipaddress,secrets
if not 3<=len(sys.argv)<=4:sys.exit("Usage: bash configure.sh turn.example.org PUBLIC_IPV4 [LOCAL_IPV4]")
host=sys.argv[1].lower()
if len(host)>253 or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}',host):sys.exit('Invalid host')
ip=ipaddress.IPv4Address(sys.argv[2])
if not ip.is_global or ip.is_multicast:sys.exit('Use a routable public IPv4 address')
local=ipaddress.IPv4Address(sys.argv[3]) if len(sys.argv)==4 else ip
if local.is_multicast or local.is_unspecified or local.is_loopback:sys.exit('Invalid interface')
directory=Path('private')
directory.mkdir(mode=0o700,exist_ok=True)
secret=directory/'TURN_SHARED_SECRET'
if not secret.exists():secret.write_text(secrets.token_hex(32))
key=secret.read_text().strip()
if not re.fullmatch('[0-9a-f]{64}',key):sys.exit('Check the protected secret file')
values={'HOST':host,'EXTERNAL':str(ip) if ip==local else f'{ip}/{local}','LOCAL':str(local),'SECRET':key}
config=Path('turnserver.conf.in').read_text()
for name,value in values.items():config=config.replace('@'+name+'@',value)
(directory/'turnserver.conf').write_text(config)
print('Generated private/turnserver.conf. Install it and copy the secret to your protected site settings.')
PY
