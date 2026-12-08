# 0013 Floor placement: a stored frame per floor, not moved geometry

Status: accepted (M9d, 2026-12-08).

## Decision

- **Each floor keeps its own plan frame.** Walls, openings, rooms, devices, routes and the background stay in the coordinates of the floor's plan image. `FloorData.placement?: { offset, rotation }` says where that frame lies in the building: plan point `p` is at `offset + R(rotation) · p`, `rotation` in degrees, clockwise on screen (x right, y down), about the plan origin, the same sense as `background.rotation` and device rotations. Absent means identity, so a floor without a placement (every floor before M9d, and normally the ground floor) defines the building frame. Height stays in `elevation`.
- **Rigid only.** The placement has no scale. A floor's scale is a fact about its plan image (`scale`); when two floors disagree, the align tool reports the ratio and offers to rescale the floor (`rescaleFloor`: drawing and image grow together), rather than hiding the error in the placement.
- **One module does the maths.** `core/geometry/floor-frame.ts` (`toBuilding`, `fromBuilding`, `composeFrames`, `invertFrame`, `relativeFrame`, `rotationAbout`, `fitTwoPairs`, `wallsInFrame`) is the only code that maps between a floor's plan and the building, or between two floors. The 3D view, cross-floor routes (M10) and agent tools (M15) call it. It is about twenty lines of textbook 2D rigid transforms, so it is written here instead of taken from a library.
- **Fitting two pairs.** `fitTwoPairs` takes the rotation from the directions of the two pairs and meets their midpoints, so a scale difference is split evenly between the pairs, and reports `scaleRatio`.
- **Schema version 2.** Floors and projects share `CURRENT_SCHEMA_VERSION`; the 1 → 2 steps are the identity, since the new field is optional.

## Why

- Moving every item into building coordinates would rewrite the whole floor (one huge patch per alignment, conflicts with anyone editing it), break the link between the drawing and the plan image it was traced on, and need doing again after every tweak. A stored frame is one small, undoable edit.
- Keeping floors in their plan frame means the 2D editor, AI import, snapping and every existing algorithm stay unchanged; only code that relates floors to each other needs the frame.
