@echo off
rem Like start.bat, but the graphics server is also reachable from other computers
rem in the network (e.g. Companion / Stream Deck on a second PC).
set "HOST=0.0.0.0"
call "%~dp0start.bat"
