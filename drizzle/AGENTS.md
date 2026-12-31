
- `members` SELECT policies read the signed-in person's churches and roles through no-argument `my_*` helpers wrapped as `(select ...)`, never per-row helper calls; before changing them, compare each person's visible member ids before and after. Why: per-row checks made every member read take over a second.
