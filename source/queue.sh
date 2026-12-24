#!/bin/bash
# worker $1 of 2: works through seeds until a STOP file appears
for s in $(seq 1 200); do
  [ -f STOP ] && exit
  if [ $((s%2)) -eq $1 ]; then ./evo 6 $s 450 >>log.txt; [ -f STOP ] && exit; ./evo 3 $s 300 i >>log.txt; [ -f STOP ] && exit; ./evo 6 $s 450 i >>log.txt
     [ $((s%4)) -lt 2 ] && ./evo 4 $s 300 i >>log.txt; fi
done
