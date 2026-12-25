// Tracks, cars and career events. Tune the game here.
{
  // Corner list per track: [x, z, corner radius, height]. The start line is halfway along the first edge.
  AO.TRACKS = {
    docks: {
      name: 'Harbor Nine', place: 'Night city, rain', hw: 9, wall: 11.5, seed: 9, lamps: 34,
      pts: [[-300,-200,60],[-300,250,60],[-80,250,45],[-80,60,45],[120,60,45],[120,320,70],[420,320,80],[420,-40,50],[260,-120,60],[260,-330,60],[-60,-330,80],[-140,-200,60]],
      flat: true, wet: true,
      light: { hemi: [0x5a6ea8, 0x3a2a30, .8], sun: [0x9db4ff, 0.55], dir: [-0.4, 0.8, 0.3], fog: 0x1c1f30, dens: 0.0036 },
      sky: { top: 0x05060d, mid: 0x12162a, hor: 0x3a2c40, sun: 0xaabbdd, sunPow: 1800, stars: 0.35, cloud: 0.55, cloudCol: 0x2b2838, ground: 0x15131a, ridge: 0x0b0c14, ridgeH: 0.05, city: 1 },
      grade: { sat: 1.08, exposure: 0.95, tint: [0.98, 0.99, 1.06], bloom: 0.42 }, night: 1,
    },
    coast: {
      name: 'Saltline Drive', place: 'Coast road, sunset', hw: 8, wall: 10, seed: 21, lamps: 60, sea: true,
      pts: [[200,-600,120,12],[260,-350,150,10],[180,-120,120,14],[270,120,130,22],[200,380,120,30],[60,560,90,26],[-120,520,70,24],[-160,340,80,34],[-60,180,70,44],[-200,20,70,50],[-120,-180,90,42],[-240,-380,90,30],[-140,-600,90,18],[30,-690,110,12]],
      tunnels: [[0.665, 0.735]],
      coast: [[-1200,20],[-900,40],[-690,110],[-600,250],[-350,312],[-120,236],[120,322],[380,256],[560,130],[700,60],[1200,20]],
      light: { hemi: [0xb9c4ea, 0x8a6a50, .55], env: 1.35, sun: [0xffb877, 5.4], dir: [0.80, 0.27, 0.42], fog: 0xe9b892, dens: 0.0011 },
      sky: { photo: ['sky_coast', 215.9], haze: [.62, .50, .34], top: 0x3a6cae, mid: 0xb9a3a4, hor: 0xffc487, sun: 0xffe0a0, sunPow: 900, stars: 0, cloud: 0.6, cloudCol: 0xffc3a0, ground: 0x4a3a3c, ridge: 0x8a6f74, ridgeH: 0.03, city: 0 },
      grade: { sat: 1.0, exposure: 0.98, tint: [1.02, 1.0, 0.97], bloom: 0.3 }, night: 0.45,
    },
    pass: {
      name: 'Blackpine Pass', place: 'Mountain road, autumn morning', hw: 7, wall: 8.8, seed: 5, lamps: 0,
      pts: [[0,-250,80,20],[0,200,90,26],[110,380,70,36],[290,400,60,46],[340,270,45,54],[180,190,28,60],[200,90,28,64],[380,130,45,70],[480,10,60,74],[420,-160,50,70],[250,-130,35,62],[180,-20,30,57],[110,-130,35,50],[220,-270,50,42],[400,-330,60,36],[340,-480,70,30],[120,-500,90,24]],
      tunnels: [[0.905, 0.955]],
      light: { hemi: [0xb8cbe6, 0x6a5a40, .5], env: 1.25, sun: [0xffeccf, 5.6], dir: [-0.55, 0.62, -0.5], fog: 0xb9c6cf, dens: 0.0016 },
      sky: { photo: ['sky_pass', 214.2], haze: [.46, .50, .56], top: 0x4d7fb5, mid: 0x9dbdd4, hor: 0xe3dccb, sun: 0xfff0cf, sunPow: 1200, stars: 0, cloud: 0.75, cloudCol: 0xf4f1ea, ground: 0x5b5a4a, ridge: 0x7f94a6, ridgeH: 0.11, city: 0 },
      grade: { sat: 1.0, exposure: 0.95, tint: [1.0, 1.0, 1.0], bloom: 0.18 }, night: 0,
    },
    mesa: {
      name: 'Red Mesa Speedway', place: 'Desert highway, afternoon', hw: 10, wall: 15, seed: 33, lamps: 0,
      pts: [[-500,-300,200,14],[-560,100,200,18],[-400,420,180,24],[-60,480,150,30],[120,300,140,22],[380,360,150,16],[620,180,160,20],[560,-120,150,26],[300,-160,110,20],[200,-360,120,14],[-100,-440,160,12]],
      jumps: [[0.20, 3.2, 60], [0.475, 3.0, 55], [0.90, 3.4, 60]],
      light: { hemi: [0xbcd4f2, 0xb8794a, .55], env: 1.25, sun: [0xffe8c8, 6.0], dir: [0.45, 0.47, -0.4], fog: 0xe6c39a, dens: 0.0008 },
      sky: { photo: ['sky_mesa', 215.9], haze: [.60, .53, .44], top: 0x2467ad, mid: 0x6fa9d4, hor: 0xf0d3aa, sun: 0xffffff, sunPow: 1500, stars: 0, cloud: 0.35, cloudCol: 0xffffff, ground: 0xb07a50, ridge: 0xb27352, ridgeH: 0.06, city: 0 },
      grade: { sat: .98, exposure: 0.8, tint: [1.03, 1.0, 0.96], bloom: 0.15 }, night: 0,
    },
  };

  // top: m/s, acc: m/s^2 off the line, grip: cornering, drift: how willingly it slides.
  // shape is the size of the body from lib/cars.js, in metres: zf and zr are the axles, wr the wheel radius.
  AO.CARS = {
    kestrel: { name: 'Kestrel S', kind: 'Lightweight coupe', price: 0, top: 62, acc: 10.0, grip: 1.0, drift: 1.0, mass: 1150, sound: [4, 1.05], color: '#f2c200',
      shape: { L: 4.19, W: 1.9, H: 1.18, zf: 1.235, zr: -1.5, wr: 0.331 } },
    mako: { name: 'Mako 350', kind: 'Street tuner', price: 18000, top: 67, acc: 11.2, grip: 1.06, drift: 1.2, mass: 1300, sound: [6, 1.0], color: '#1467d8',
      shape: { L: 4.32, W: 1.88, H: 1.31, zf: 1.35, zr: -1.29, wr: 0.327 } },
    hammer: { name: 'Hammerhead 427', kind: 'Muscle', price: 32000, top: 71, acc: 13.0, grip: .97, drift: 1.4, mass: 1650, sound: [8, .72], color: '#c81e1e',
      shape: { L: 4.68, W: 1.95, H: 1.21, zf: 1.23, zr: -1.48, wr: 0.343 } },
    vesper: { name: 'Vesper RS', kind: 'Grand tourer', price: 55000, top: 76, acc: 13.6, grip: 1.14, drift: 1.05, mass: 1500, sound: [6, 1.12], color: '#d9dde0',
      shape: { L: 4.41, W: 1.9, H: 1.27, zf: 1.19, zr: -1.18, wr: 0.32 } },
    stiletto: { name: 'Stiletto V10', kind: 'Supercar', price: 98000, top: 83, acc: 15.2, grip: 1.22, drift: 1.0, mass: 1420, sound: [10, 1.25], color: '#ff6a00',
      shape: { L: 4.43, W: 2.0, H: 1.14, zf: 1.22, zr: -1.4, wr: 0.33 } },
    monarch: { name: 'Monarch X1', kind: 'Hypercar', price: 165000, top: 91, acc: 17.0, grip: 1.3, drift: 1.05, mass: 1380, sound: [12, 1.18], color: '#17191d',
      shape: { L: 4.28, W: 2.1, H: 1.07, zf: 1.26, zr: -1.42, wr: 0.335 } },
    // Not for sale
    cop: { name: 'Interceptor', top: 78, acc: 14.5, grip: 1.12, drift: 1, mass: 1800, sound: [8, .8], color: '#15171b',
      shape: { L: 4.68, W: 1.95, H: 1.21, zf: 1.23, zr: -1.48, wr: 0.343, cop: 1 } },
    sedan: { name: 'Coupe', top: 40, acc: 6, grip: 1, drift: 1, mass: 1400, sound: [4, .9], color: '#8c959c',
      shape: { L: 4.64, W: 1.95, H: 1.22, zf: 1.28, zr: -1.34, wr: 0.327 } },
    van: { name: 'Commuter', top: 36, acc: 5, grip: .9, drift: 1, mass: 1500, sound: [4, .8], color: '#e4e4de',
      shape: { L: 4.32, W: 1.88, H: 1.31, zf: 1.35, zr: -1.29, wr: 0.327 } },
  };
  AO.CAR_ORDER = ['kestrel', 'mako', 'hammer', 'vesper', 'stiletto', 'monarch'];
  AO.PAINTS = ['#f2c200', '#ff6a00', '#c81e1e', '#8a1440', '#5b2a86', '#1467d8', '#0e8f9c', '#2f7d3a', '#d9dde0', '#6c737a', '#17191d', '#e8518d'];
  AO.NEONS = ['', '#ff2d2d', '#ffb300', '#27e0ff', '#3d5bff', '#c23dff', '#ffffff'];
  AO.UPGRADES = {
    engine: { name: 'Engine', does: 'Acceleration and top speed' },
    tires: { name: 'Tires', does: 'Cornering grip and braking' },
    nitro: { name: 'Nitro', does: 'Bigger tank, harder kick' },
  };
  AO.upgradeCost = (car, lvl) => Math.round((2500 + AO.CARS[car].price * 0.12) * (lvl + 1) / 100) * 100;

  AO.RIVALS = ['Juno', 'Brick', 'Saint', 'Vex', 'Pim', 'Okoro', 'Lark', 'Dutch', 'Mirei', 'Tomas', 'Fenn', 'Sable'];
  // type: race | knockout | duel | time | drift | pursuit
  AO.CAREER = [
    { title: 'Harbor crew', boss: 'Juno', events: [
      { id: 'c1a', type: 'race', track: 'docks', laps: 2, name: 'First shift', field: 5, tier: ['kestrel'], skill: .8, prize: 7000 },
      { id: 'c1b', type: 'time', track: 'coast', laps: 1, name: 'Beat the tide', goals: [66, 73, 85], prize: 6000 },
      { id: 'c1c', type: 'duel', track: 'docks', laps: 2, name: 'Juno', field: 1, tier: ['mako'], skill: .67, prize: 12000 } ] },
    { title: 'Coast road', boss: 'Brick', events: [
      { id: 'c2a', type: 'drift', track: 'pass', laps: 1, name: 'Loose leaves', goals: [7000, 3500, 1500], prize: 9000 },
      { id: 'c2b', type: 'race', track: 'coast', laps: 2, name: 'Golden hour', field: 5, tier: ['mako', 'kestrel', 'hammer'], skill: .85, prize: 12000 },
      { id: 'c2c', type: 'pursuit', track: 'docks', name: 'Curfew', bounty: 15000, heat: 1, prize: 14000 },
      { id: 'c2d', type: 'duel', track: 'coast', laps: 2, name: 'Brick', field: 1, tier: ['hammer'], skill: .83, prize: 20000 } ] },
    { title: 'High ground', boss: 'Saint', events: [
      { id: 'c3a', type: 'knockout', track: 'mesa', laps: 5, name: 'Last one rolling', field: 5, tier: ['hammer', 'vesper', 'mako'], skill: .93, prize: 20000 },
      { id: 'c3b', type: 'race', track: 'pass', laps: 2, name: 'Sirens in the pines', field: 5, tier: ['vesper', 'hammer', 'mako'], skill: .94, cops: 2, prize: 24000 },
      { id: 'c3c', type: 'drift', track: 'docks', rev: 1, laps: 1, name: 'Wet work', goals: [10000, 6000, 3000], prize: 18000 },
      { id: 'c3d', type: 'duel', track: 'pass', laps: 2, name: 'Saint', field: 1, tier: ['vesper'], skill: .91, prize: 36000 } ] },
    { title: 'Top of the list', boss: 'Vex', events: [
      { id: 'c4a', type: 'pursuit', track: 'mesa', name: 'State line', bounty: 40000, heat: 3, prize: 38000 },
      { id: 'c4b', type: 'knockout', track: 'coast', rev: 1, laps: 5, name: 'Undertow', field: 5, tier: ['stiletto', 'vesper', 'hammer'], skill: .97, prize: 40000 },
      { id: 'c4c', type: 'race', track: 'docks', rev: 1, laps: 3, name: 'Last shift', field: 5, tier: ['stiletto', 'vesper', 'stiletto'], skill: .94, cops: 3, prize: 48000 },
      { id: 'c4d', type: 'duel', track: 'mesa', laps: 3, name: 'Vex', field: 1, tier: ['monarch'], skill: 1.0, cops: 2, prize: 90000 } ] },
  ];
  AO.TYPES = {
    race: { name: 'Circuit race', how: 'Finish in the top three.' },
    knockout: { name: 'Knockout', how: 'Last car across the line each lap is out.' },
    duel: { name: 'Duel', how: 'One on one. Win it.' },
    time: { name: 'Time attack', how: 'Beat the clock from a rolling grid.' },
    drift: { name: 'Drift', how: 'Hold slides to build a chain. Hitting a wall drops it.' },
    pursuit: { name: 'Pursuit', how: 'Earn the bounty, then lose the police.' },
  };
}
