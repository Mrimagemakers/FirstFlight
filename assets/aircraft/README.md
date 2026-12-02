# Drop-in aircraft models

This folder includes the twelve First Flight aircraft as GLB 2.0 assets with embedded
PBR materials and livery textures. Sky Challenge associates each model with its existing
aircraft entry through `aircraft.json`.

Any aircraft in the Sky Challenge can be replaced with your own 3D model (CC0, CC-BY, public domain,
a model you bought, or one exported from Unity or Blender).

1. Export the model as **GLB** (glTF binary). From Unity, use the glTF exporter (UnityGLTF or glTFast);
   from Blender, File → Export → glTF 2.0 (.glb). Keep it under about 3 MB and 50,000 triangles for phones
   and VR headsets.
2. Put the file in this folder, for example `assets/aircraft/jumbo.glb`.
3. List it in `aircraft.json` under the aircraft's key:

```json
{
  "jumbo": { "file": "jumbo.glb", "nose": "+z", "credit": "Jumbo jet by Author Name, CC0" }
}
```

Keys: `trainer`, `aerobat`, `bush`, `ultralight`, `biplane`, `classic`, `warbird`, `cargo`, `bizjet`,
`airliner`, `jumbo`, `fighter`.

Options:

| Field | Meaning |
|---|---|
| `file` | The GLB file in this folder (required). |
| `nose` | Which way the model's nose points: `+z` (Unity and glTF default), `-z`, `+x` or `-x`. |
| `length` | Length in metres. Leave it out to match the built-in aircraft's length. |
| `scale` | Extra size multiplier after fitting. |
| `y`, `z` | Nudge the model up or forward (metres) if it doesn't sit right on its wheels. |
| `spinAxis` | Axis that nodes named prop / rotor / fan / blade spin around (`x`, `y` or `z`). |
| `nativeTransform` | Used by the included First Flight exports, which are already sized and positioned in the game's flight coordinates. Omit for other models to use automatic fitting. |
| `keepGear` | Keep the built-in landing gear visible under the model (for models that have no wheels of their own). Pair it with `y` to lift the model clear of the wheels. |
| `credit` | Author and licence, shown in the browser console. Also add it to the About screen for CC-BY models. |

The game sizes the model to the built-in aircraft and seats it on the landing gear. If a file is missing or
broken, the built-in aircraft is used.
