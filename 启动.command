#!/bin/zsh
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  NODE_BIN="$(command -v node)"
elif [[ -x /usr/local/bin/node ]]; then
  NODE_BIN=/usr/local/bin/node
elif [[ -x /opt/homebrew/bin/node ]]; then
  NODE_BIN=/opt/homebrew/bin/node
else
  print '需要先安装 Node.js，再打开本启动文件。'
  read -k 1 '?按任意键关闭'
  exit 1
fi
"$NODE_BIN" scripts/serve.mjs --open
if [[ $? -ne 0 ]]; then
  read -k 1 '?启动未完成，按任意键关闭'
fi
