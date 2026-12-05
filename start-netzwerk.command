#!/bin/bash
# Like start.command, but the graphics server is also reachable from other computers
# in the network (e.g. Companion / Stream Deck on a second computer).
HOST=0.0.0.0 exec "$(dirname "$0")/start.command"
