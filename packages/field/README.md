# @fne/field

The field engine, 22 players moving through one snap in yards and seconds. It was moved from the Gridiron 3D sim and imports nothing but `@fne/kernel`, so it runs the same in the worker, in Node and in a test.

`x` runs from goal line to goal line (-50 to 50, with the end zones out to 60) and `z` runs from sideline to sideline. A play is advanced in fixed steps of 1/120 s, and the same state and seed always give the same frames.

`src/testing/golden.ts` records 858 snaps. A change that is meant to alter how plays unfold records them again, and any other change must leave them as they are.
