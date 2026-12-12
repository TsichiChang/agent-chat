#!/usr/bin/env bash
# Manual Raycast host check. No clipboard access, keystroke injection, or API requests.
set -eu
step() { printf '\n%s\n' "$1"; read -r -p '完成后按回车：' _; }
if ! [ -t 0 ]; then
  printf '%s\n' '需要在交互终端用两个测试标记检查 Raycast 原生选区；未执行。' >&2
  exit 2
fi
step '在能复现问题的应用里，复制测试文字 CLIP-A，然后用鼠标选中另一段 SEL-B。不要复制 SEL-B。'
step '用平时的方式唤起 Raycast，打开 Ask Selected Text，Question 留空。不要发送。查看选区预览，必要时用 Actions → View Selected Text。'
read -r -p '看到的是 [1] SEL-B / [2] CLIP-A / [3] 没有选区？ ' observed
case "$observed" in
  1) printf '%s\n' 'PASS: host returned the selection';;
  2) printf '%s\n' 'FAIL: host returned the clipboard marker'; exit 1;;
  3) printf '%s\n' 'FAIL: host did not return a selection'; exit 1;;
  *) printf '%s\n' '结果不明确，不要粘贴任何真实内容。'; exit 2;;
esac
