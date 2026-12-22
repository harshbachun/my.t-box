# Runs on the box in one shell while the phone is connected. One command per line, "@" after each:
#   D scan key = press and hold, U = let go, T scan key = tap, X command = run it, H = still here
# scan is the octal key number of the box's own "Hi keyboard" (see its .kl file); key is the Android number,
# used with the slow "input" program only if that keyboard is missing.
d=;f=
while read -r a b;do case "$a$b" in N:*'"Hi keyboard"'*)f=1;;N:*)f=;;H:*)[ "$f" ]&&for x in $b;do case $x in *event[0-9]*)d=/dev/input/${x##*=};;esac;done;;esac;done </proc/bus/input/devices
[ "$d" ]&&{ (:>$d) 2>/dev/null||d=;}
[ "$d" ]&&exec 3>$d
z='\0000\0000\0000\0000\0000\0000\0000\0000'
w(){ print -n "$z\\0001\\0000\\0$1\\0000\\0$2\\0000\\0000\\0000$z$z">&3;}
h=
# However this ends (phone gone, line cut mid-answer), let go of a held key first.
trap '[ "$h" ]&&w $h 000;h=' EXIT
trap 'exit' HUP INT TERM
trap '' PIPE
while :;do
if [ "$h" ];then read -r -t 1 c k i||{ w $h 000;h=;continue;}
else read -r -t 900 c k i||break;fi
case $c in
D)if [ "$d" ];then [ "$h" ]&&w $h 000;w $k 001;h=$k;else input keyevent $i </dev/null >/dev/null 2>&1;fi;;
U)[ "$h" ]&&w $h 000;h=;;
T)if [ "$d" ];then w $k 001;w $k 000;else input keyevent $i </dev/null >/dev/null 2>&1;fi;;
X)$k $i </dev/null >/dev/null 2>&1;;
esac
print @ 2>/dev/null||exit
done
