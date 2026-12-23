#!/bin/bash
set -eu
classes='ChatLink AlertRestart LiveSchedule LockState MessageRule RingWindow ScreenRows'
java -m jdk.compiler/com.sun.tools.javac.Main -classpath build/classes -d checks $(for f in $classes; do echo android/tests/${f}Test.java; done)
for f in $classes; do java -ea -cp checks:build/classes in.vynk.cloud.${f}Test; done
