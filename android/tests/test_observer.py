"""Parser fixtures only. These checks do not access a phone."""
from pathlib import Path
import runpy
observer=runpy.run_path(str(Path(__file__).resolve().parents[1]/'check-ringing.py'))
network=observer['network']
report='Active default network: 102\nnetwork{101} Transports: WIFI Capabilities: INTERNET&VALIDATED\nnetwork{102} Transports: CELLULAR Capabilities: INTERNET&VALIDATED'
assert network(report)=='CELLULAR'
assert network(report.replace('102\n','101\n'))=='WIFI'
assert network(report.replace('CELLULAR','VPN')) is None
assert network(report.replace('VALIDATED','NOT_VPN')) is None
assert network('') is None
assert observer['sleeping']('mWakefulness=Asleep')
assert not observer['sleeping']('mWakefulness=Awake')
assert not observer['no_chat_activity']('')
assert not observer['no_chat_activity']('ACTIVITY MANAGER ACTIVITIES\nin.connectchat.stable/.MainActivity')
assert observer['no_chat_activity']('ACTIVITY MANAGER ACTIVITIES\nexample/.Other')
records='NotificationRecord(0 pkg=in.connectchat.stable id=110 )\nNotification Archive\nNotificationRecord(0 pkg=in.connectchat.stable id=111 )'
assert observer['has_notification'](records,110)
assert not observer['has_notification'](records,111)
print('PASS observer fixtures for default transport, sleeping phone, closed activity and archived notifications')
