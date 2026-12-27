FIX TERMS: .empty; .loc

THE FIX IN WORDS:
Check the frame before you take a row: if paris.empty. Then find out why it is shorter than you thought, often a filter that matches nothing. If the number is a label from the index and not a position, use .loc.

CAUSE:
cause: .iloc goes by position, 0 to len(df) - 1. our filter for Paris matched no order, so there wasn't even a row 0
the index can show 10, 11, 12 on a frame of three rows. iloc[10] fails there, loc[10] works

STORIES:
- a slice never complains: iloc[3:5] past the end gives an empty frame. so does head(1)
- a list of positions has almost the same message in the plural, positional indexers are out-of-bounds
- iloc[-1] is the last row, but iloc[-4] on three rows fails like iloc[3]
- assigning to a row that isn't there says iloc cannot enlarge its target object
- iat has other words for it: index 3 is out of bounds for axis 0 with size 3
