#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
java -m jdk.compiler/com.sun.tools.javac.Main -d "$out" src/in/connectchat/stable/{LiveCipher,LiveSchedule}.java tests/LiveScheduleTest.java
java -cp "$out" in.connectchat.stable.LiveScheduleTest
