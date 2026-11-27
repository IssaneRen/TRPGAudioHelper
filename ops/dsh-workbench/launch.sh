#!/bin/sh
set -eu
node_root=/opt/issane-agent/node
if [ -x "$node_root/bin/node" ]; then
  PATH="$node_root/bin:$PATH"
  export PATH
fi
exec node /opt/issane-agent/app/server.mjs
