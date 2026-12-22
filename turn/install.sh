#!/usr/bin/env bash
# For a dedicated Debian 13 host with coturn and systemd.
set -euo pipefail
cd "$(dirname "$0")"
if [[ $EUID != 0 || $# != 2 ]];then
 echo "Run sudo bash install.sh /path/to/fullchain.pem /path/to/privkey.pem" >&2
 exit 2
fi
config=private/turnserver.conf
test -s "$config" || { echo "Run configure.sh first";exit 1; }
command -v turnserver >/dev/null
id turnserver >/dev/null
host=$(sed -n 's/^realm=//p' "$config")
openssl x509 -in "$1" -noout -checkend 86400
openssl x509 -in "$1" -noout -checkhost "$host" |grep -F 'does match certificate' >/dev/null || { echo "Certificate name mismatch";exit 1; }
cmp <(openssl x509 -in "$1" -noout -pubkey) <(openssl pkey -in "$2" -pubout)
if [[ -s /etc/turnserver.conf ]];then
 install -o root -g root -m 600 /etc/turnserver.conf "/etc/turnserver.conf.before-connectchat-$(date +%s)"
fi
install -d -m 750 -o root -g turnserver /etc/coturn/tls
install -o root -g turnserver -m 640 "$1" /etc/coturn/tls/fullchain.pem
install -o root -g turnserver -m 640 "$2" /etc/coturn/tls/privkey.pem
install -o root -g turnserver -m 640 "$config" /etc/turnserver.conf
systemctl enable coturn
systemctl restart coturn
sleep 2
systemctl is-active coturn
echo "Now check firewall rules, both public transports and real-device relay selection."
