# vibecoded-slop

## Apex Outlaws

**[Play Apex Outlaws](https://claude.ai/artifact/AEHkhC8F5Zcq63iRNatUVq)**

A 3D arcade street racer for the browser, in the spirit of Need for Speed. Open `index.html` in a desktop browser with WebGL 2. There is no build step and no server.

- **Career:** 15 events over four chapters, each ending in a duel with a named rival.
- **Events:** circuit race, knockout, duel, time attack, drift and police pursuit.
- **Roads:** rainy night city, sunset coast, autumn mountain pass and desert highway, each also reversed.
- **Garage:** six cars, three upgrade lines, paint, stripes and underglow. Progress is saved in the browser.
- **Graphics:** Low, Medium and High in Settings. High adds ambient occlusion and live reflections in your car's paint; drop to Medium if it runs slowly.
- **Quick race:** any car on any road, without career progress.

| Control | Keyboard | Gamepad |
| --- | --- | --- |
| Drive | WASD or arrows | Triggers and left stick |
| Handbrake, starts a drift | Space | A |
| Nitro | Shift or N | X or B |
| Camera | C | |
| Look back | B | Left bumper |
| Reset to road | R | Y |
| Pause | Esc or P | Start |

Driving help, on by default, slows the car for corners and guides the steering. Turn it off in Settings for full control.

Touch screens get on-screen buttons and automatic throttle.

### Code

| File | What it holds |
| --- | --- |
| `js/data.js` | Tracks, cars, career events. Start here to tune the game |
| `js/track.js` | Corner lists to road samples, racing line |
| `js/sim.js` | Car physics, collisions, AI drivers |
| `js/race.js` | Event rules, police, camera |
| `js/world.js` | Terrain, road, buildings and scenery |
| `js/cars.js` | Car paint, glass, lights and wheels on top of the models in `lib/cars.js` |
| `js/materials.js` | Shaders for ground, wet road, building windows and foliage |
| `js/fx.js`, `js/audio.js`, `js/hud.js` | Post-processing and particles, synthesised sound, HUD |
| `js/main.js` | Menus, input, saves, frame loop |
| `lib/*.js` | three.js, car models, photos and tree images, embedded so the game runs from a file |

### Credits

- **Cars:** Speed Dreams contributors, Free Art License 1.3. Names and changes are in `lib/CARS-LICENSE.txt`. `lib/cars.js` stays under that licence.
- **Skies, rock, soil, grass, asphalt, brick and concrete:** photographs from [Poly Haven](https://polyhaven.com), CC0.
- **Trees:** ez-tree, MIT (`lib/EZTREE-LICENSE.txt`).
- **Rendering:** three.js r180, MIT (`lib/THREE-LICENSE.txt`), and N8AO ambient occlusion, CC0.

Terrain, buildings, wheels and all sound are generated in code. The font loads from Google Fonts and falls back to a system font offline.
