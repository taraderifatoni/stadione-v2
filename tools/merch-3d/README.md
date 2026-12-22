# Merch 3D mannequin (public/merch/kit-man.glb)

Built offline with `bpy` (Blender as a Python module, `pip install bpy numpy`):

1. Base mesh, macro targets and rig weights come from MakeHuman (https://github.com/makehumancommunity/makehuman),
   `makehuman/data/{3dobjs/base.obj,targets/macrodetails,rigs}`. Those assets are **CC0 1.0** (see the project's
   LICENSE.md, section C), so commercial use needs no attribution. The MakeHuman program code (AGPL) is not used.
2. `build.py` shapes a male body, poses the arms (linear blend skinning), scales to ~1.79 m, then `garments.py`
   shapes jersey, sleeves, trims and shorts over the body (offset, smoothing, clearance against the body, folds),
   cuts the head at the neck, writes UVs and exports GLB.
3. Run: `python build.py -- out.glb` with `DATA` in build.py pointing at a MakeHuman checkout.

Runtime (`src/lib/merch/mannequin3d.ts`) recolours/textures the meshes from the Studio design.
Limits: crew neck only (V / Polo collars not modelled), no long sleeves or singlet cut, shorts only.
