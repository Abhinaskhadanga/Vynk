"""Observe ConnectChat notifications on two USB-connected Android phones. No app data is changed."""
import argparse
import re
import subprocess
import time

def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=12, text=True)

def has_notification(records, number):
    # Exclude historical, snoozed and queued entries from active notifications.
    records=re.split(r'(?im)^\s*(?:Snoozed notifications|Enqueued Notification List|Archive|Notification Archive|Historical notifications)\b',records)[0]
    return any("NotificationRecord(" in line and "pkg=in.connectchat.stable " in line
               and re.search(r"\bid="+str(number)+r"\b", line) for line in records.splitlines())

def network(report):
    """Use only the active default network. Reject ambiguous and VPN transports."""
    current = re.search(r'Active default network:\s*(\d+)\b',report,re.I)
    if not current:
        return None
    for line in report.splitlines():
        if not re.search(r'network\{'+current[1]+r'\}',line):
            continue
        found = re.search(r'Transports:\s*([A-Z_|&]+)\s+Capabilities:',line)
        if found and found[1] in ('WIFI','CELLULAR') and re.search(r'\bVALIDATED\b',line):
            return found[1]
    return None

def sleeping(report):
    return bool(re.search(r'\bmWakefulness=(Asleep|Dozing)\b',report))

def no_chat_activity(report):
    return bool(re.search(r'ACTIVITY MANAGER ACTIVITIES',report)) and 'in.connectchat.stable/' not in report

def verify_conditions(devices,receiver):
    def dump(serial,name,*parts):
        return adb('-s',serial,'shell','dumpsys',name,*parts)
    pair=[network(dump(s,'connectivity')) for s in devices]
    if set(pair)!={'WIFI','CELLULAR'}:
        raise SystemExit('Could not verify separate validated Wi-Fi and cellular connections. Check the default networks and VPN settings.')
    if not no_chat_activity(dump(receiver,'activity','activities')):
        raise SystemExit('Cannot confirm that the receiving activity is closed. Swipe ConnectChat away from Recents.')
    if not sleeping(dump(receiver,'power')):
        raise SystemExit('The receiving phone must be asleep or dozing before the call.')
    print('Verified Wi-Fi and cellular defaults, no receiving activity and sleeping receiver.',flush=True)
    return pair

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--receiver", required=True, help="ADB serial of receiving phone")
    parser.add_argument("--strict",action="store_true",help="Check network transports, receiver activity and sleep state")
    args = parser.parse_args()
    devices = [s.split()[0] for s in adb("devices").splitlines() if s.endswith("\tdevice")]
    if len(devices)!=2 or args.receiver not in devices:
        raise SystemExit("Connect and authorize exactly two phones and specify the receiver.")
    for serial in devices:
        if serial.startswith("emulator-") or adb("-s",serial,"shell","getprop","ro.kernel.qemu").strip()=="1":
            raise SystemExit("Emulator detected. Use physical phones.")
        if not adb("-s",serial,"shell","pm","path","in.connectchat.stable").strip():
            raise SystemExit("Install ConnectChat Stable on both phones.")
    def read():
        return adb("-s",args.receiver,"shell","dumpsys","notification")
    if args.strict:
        initial=verify_conditions(devices,args.receiver)
    before=read()
    if not has_notification(before,110):
        raise SystemExit("Listener notification unavailable. Check Call alerts and notification access.")
    if has_notification(before,111):
        raise SystemExit("Wait for the current call notification to clear.")
    print("With the receiving app swiped away and screen locked, call now from the other phone.",flush=True)
    deadline=time.monotonic()+65
    while time.monotonic()<deadline:
        if has_notification(read(),111):
            if args.strict:
                final=[network(adb('-s',s,'shell','dumpsys','connectivity')) for s in devices]
                if initial!=final:
                    raise SystemExit('Notification appeared, but the network changed or could not be verified.')
            print("Incoming notification observed. Check sound, answer, and confirm two-way media separately.")
            return
        time.sleep(1)
    raise SystemExit("No incoming notification observed within 65 seconds.")

if __name__=="__main__":
    main()
