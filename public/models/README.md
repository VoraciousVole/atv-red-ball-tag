# Optional 3D Showcase Models (`.glb`)

Drop `.glb` models into this folder (`public/models/`) to automatically upgrade **Iron Rail Canyon** (`iron_rail`) on `MED` and `HIGH` graphics—while keeping `LOW` graphics and the other 4 maps fast and untouched!

| Filename | Used For | Notes |
| --- | --- | --- |
| `raptor-atv.glb` | Optimized Yamaha Raptor MX quad bike (2.75m, `+Z` forward, `y=0` tires) | Tints `Paint_Body` per player color; animates `Wheel_FL`/`FR`/`RL`/`RR` |
| `mx-rider.glb` | Seated motocross rider posed to the Raptor's saddle, pegs & grips | Tints `Rider_Jersey` per player color; leans `Rider_Root` into turns |
| `train-locomotive.glb` | Lead locomotive on the Iron Rail Canyon track | Auto-scaled `13.6m` |
| `train-wagon.glb` | Trailing freight wagons (cloned for cars 2–5) | Auto-scaled `12.0m` |

If any file is absent, Iron Rail Canyon gracefully falls back to its built-in procedural meshes.

## Attribution

`raptor-atv.glb` is based on ["Yamaha raptor ATV"](https://sketchfab.com/3d-models/yamaha-raptor-atv-b026fcf1e33244ab9a76d799d115cb00) by [moto man 135](https://sketchfab.com/csharp122705), licensed under [CC-BY-4.0](http://creativecommons.org/licenses/by/4.0/), decimated and upgraded with custom MX wheels and race hardware.
