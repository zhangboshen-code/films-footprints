/* Valley Letters: a small inhabited alpine settlement, built from static geometry.
   Call before the scene's static batching step. All resources belong to ValleyScene. */
(() => {
  'use strict';
  window.decorateValley = function decorateValley(world) {
    if (world.valleySettlement) return world.valleySettlement;
    const T = window.THREE, V = (x, y, z) => new T.Vector3(x, y, z);
    const group = new T.Group(); group.name = 'Valley / hillside settlement';
    world.scene.add(group); world.valleySettlement = group;
    let seed = 7319;
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
    const material = (color, options = {}) => world._mat(new T.MeshStandardMaterial({ color, roughness: .93, ...options }));
    const m = {
      stone: material('#949c94', { map: world.m.stone.map }),
      mortar: material('#737d77'), plaster: material('#b6b9a8'),
      wood: material('#776450', { map: world.m.wood.map }),
      paleWood: material('#908370', { map: world.m.wood.map }),
      timber: world.m.timber,
      roof: [material('#526166'), material('#59676b'), material('#5e6c6d')],
      sill: material('#8c9588'), flower: material('#b7828c'),
      whiteFlower: material('#cccbb1'), stem: material('#617351'), leaf: material('#758263'),
      window: material('#bca275', { emissive: new T.Color('#dcad68').convertSRGBToLinear(), emissiveIntensity: .25 }),
      lamp: material('#e7c18b', { emissive: new T.Color('#e7b76f').convertSRGBToLinear(), emissiveIntensity: .8 })
    };
    const stoneGeo = world._geo(new T.IcosahedronGeometry(1, 0));
    const flowerGeo = world._geo(new T.IcosahedronGeometry(1, 0));
    const plank = (size, position, mat, parent = group, rot = 0) => {
      const mesh = world._box(size, V(...position), mat, parent); mesh.rotation.y = rot; return mesh;
    };
    const beam = (a, b, width, mat, parent = group) => world._beam(V(...a), V(...b), width, mat, parent, true);
    const rock = (position, scale, mat = m.stone, parent = group) => {
      const mesh = world._mesh(stoneGeo, mat, V(...position), parent);
      mesh.scale.set(...scale); mesh.rotation.set(.1 * rand(), rand() * 3, rand() * .15); return mesh;
    };
    function flowers(x, z, count, radius = .45, parent = group, ground = null) {
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * radius;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        const y = ground === null ? world.height(px, pz) + .04 : ground;
        const h = .13 + rand() * .17;
        beam([px, y, pz], [px + .02, y + h, pz], .015, m.stem, parent);
        const petal = world._mesh(flowerGeo, i % 4 ? m.whiteFlower : m.flower, V(px + .02, y + h, pz), parent, false);
        petal.scale.set(.055, .025, .055);
      }
    }
    function lamp(parent, x, y, z) {
      beam([x, y + .15, z - .13], [x, y + .15, z + .1], .045, world.m.metal, parent);
      plank([.19, .23, .16], [x, y, z + .11], m.lamp, parent);
      plank([.25, .045, .22], [x, y + .135, z + .11], world.m.metal, parent);
      plank([.23, .045, .2], [x, y - .135, z + .11], world.m.metal, parent);
      for (const dx of [-.09, .09]) beam([x + dx, y - .13, z + .2], [x + dx, y + .13, z + .2], .022, world.m.metal, parent);
    }
    function windowBay(parent, x, y, z, width = .76, height = .94) {
      plank([width + .15, height + .14, .09], [x, y, z], m.timber, parent);
      plank([width, height, .045], [x, y, z + .06], m.window, parent);
      plank([.045, height, .07], [x, y, z + .09], m.timber, parent);
      plank([width, .045, .07], [x, y + .05, z + .09], m.timber, parent);
      for (const side of [-1, 1]) {
        plank([.20, height + .16, .08], [x + side * (width / 2 + .19), y, z + .04], m.paleWood, parent);
        for (let n = -2; n <= 2; n++) plank([.205, .025, .025], [x + side * (width / 2 + .19), y + n * .16, z + .09], m.wood, parent);
      }
      plank([width + .30, .095, .25], [x, y - height / 2 - .10, z + .08], m.sill, parent);
      plank([width + .12, .15, .23], [x, y - height / 2 - .04, z + .13], m.wood, parent);
      for (let i = 0; i < 5; i++) {
        const flower = world._mesh(flowerGeo, i % 2 ? m.flower : m.leaf, V(x - width * .38 + i * width * .19, y - height / 2 + .08, z + .19), parent, false);
        flower.scale.set(.07, .08, .065);
      }
    }
    function chalet(x, z, width, depth, rotation, variant) {
      const home = new T.Group(); home.name = variant === 1 ? 'Old meadow storehouse' : 'Hillside chalet';
      home.userData.footprint = [width, depth];
      home.position.set(x, world.height(x, z) - .03, z); home.rotation.y = rotation; group.add(home);
      const eave = variant === 1 ? 2.05 : 2.55, rise = width * .31;
      const foundation = .52;
      plank([width, foundation + .35, depth], [0, foundation / 2 - .17, 0], m.mortar, home);
      // Irregular coursed masonry continues below the terrain, avoiding floating foundations.
      for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < Math.ceil(width / .52); i++) {
          const xx = -width / 2 + .26 + i * .52;
          if (xx > width / 2 - .1) continue;
          for (const side of [-1, 1]) plank([.46 + rand() * .05, .20, .13], [xx, -.12 + layer * .22, side * (depth / 2 + .025)], m.stone, home);
        }
        for (let j = 0; j < Math.ceil(depth / .55); j++) {
          const zz = -depth / 2 + .26 + j * .55;
          for (const side of [-1, 1]) plank([.13, .20, .46], [side * (width / 2 + .025), -.12 + layer * .22, zz], m.stone, home);
        }
      }
      plank([width, eave - foundation, depth], [0, (eave + foundation) / 2, 0], variant === 1 ? m.wood : m.plaster, home);
      for (const xx of [-width / 2, 0, width / 2]) for (const zz of [-depth / 2 - .025, depth / 2 + .025]) {
        plank([.105, eave - foundation + .12, .11], [xx, (eave + foundation) / 2, zz], m.timber, home);
      }
      for (const yy of [foundation + .05, eave - .03]) plank([width + .15, .13, depth + .13], [0, yy, 0], m.wood, home);
      // Short vertical boards under the eaves give the roof a wooden supporting band.
      for (let i = 0; i < Math.ceil(width / .24); i++) {
        const xx = -width / 2 + .12 + i * .24;
        for (const side of [-1, 1]) plank([.21, .38, .06], [xx, eave - .20, side * (depth / 2 + .04)], i % 4 ? m.wood : m.paleWood, home);
      }
      const gable = world._geo(new T.BufferGeometry());
      gable.setAttribute('position', new T.Float32BufferAttribute([-width / 2, eave, 0, width / 2, eave, 0, 0, eave + rise, 0], 3));
      gable.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); gable.computeVertexNormals();
      for (const side of [-1, 1]) {
        const face = world._mesh(gable, m.wood, V(0, 0, side * depth / 2), home); if (side < 0) face.rotation.y = Math.PI;
        beam([-width / 2, eave, side * (depth / 2 + .04)], [0, eave + rise, side * (depth / 2 + .04)], .12, m.timber, home);
        beam([width / 2, eave, side * (depth / 2 + .04)], [0, eave + rise, side * (depth / 2 + .04)], .12, m.timber, home);
      }
      const overhang = .30, half = width / 2 + overhang, angle = Math.atan2(rise + .14, half), slope = Math.hypot(half, rise + .14);
      const rows = 6, columns = Math.ceil((depth + .75) / .43), tileDepth = (depth + .75) / columns;
      for (const side of [-1, 1]) {
        const under = plank([slope, .10, depth + .72], [side * half / 2, eave + rise / 2 - .07, 0], m.roof[0], home); under.rotation.z = -side * angle;
        for (let row = 0; row < rows; row++) {
          const t = (row + .5) / rows;
          for (let col = 0; col < columns; col++) {
            const zz = -depth / 2 - .36 + (col + .5) * tileDepth;
            const slate = rand();
            const tile = plank([slope / rows + .025, .045, tileDepth - .025],
              [side * half * (1 - t), eave - .13 + (rise + .14) * t + .09, zz + (row % 2 ? .045 : -.045)], m.roof[slate < .56 ? 0 : slate < .86 ? 1 : 2], home);
            tile.rotation.z = -side * angle;
          }
        }
      }
      plank([.16, .13, depth + .87], [0, eave + rise + .025, 0], m.roof[1], home);
      // A single chimney and front door keep these homes secondary to the postal station.
      if (variant !== 1) {
        plank([.39, .95, .40], [-width * .26, eave + rise - .05, -depth * .24], m.stone, home);
        plank([.50, .10, .50], [-width * .26, eave + rise + .46, -depth * .24], m.roof[0], home);
      }
      const doorX = variant === 1 ? 0 : -width * .24;
      plank([.81, 1.50, .08], [doorX, foundation + .75, depth / 2 + .07], m.timber, home);
      for (let i = 0; i < 5; i++) plank([.137, 1.39, .025], [doorX - .30 + i * .15, foundation + .75, depth / 2 + .13], m.wood, home);
      plank([.09, .04, .05], [doorX + .23, foundation + .77, depth / 2 + .16], world.m.brass, home);
      plank([1.14, .17, .56], [doorX, .23, depth / 2 + .24], m.stone, home);
      if (variant !== 1) windowBay(home, width * .23, 1.57, depth / 2 + .065, .67, .83);
      else windowBay(home, 0, eave + .22, depth / 2 + .065, .40, .35);
      const sideWindow = new T.Group(); sideWindow.position.set(width / 2 + .03, 0, -.17); sideWindow.rotation.y = Math.PI / 2; home.add(sideWindow);
      windowBay(sideWindow, 0, 1.46, 0, .72, .72);
      lamp(home, doorX + .62, eave - .15, depth / 2 + .10);
      // Stacked firewood and a simple seat are small, legible signs of habitation.
      for (let i = 0; i < 5; i++) for (let row = 0; row < 2; row++) {
        const log = world._mesh(world.cylinder, m.paleWood, V(-width / 2 - .30, .22 + row * .22, -.75 + i * .23), home);
        log.scale.set(.20, .68, .20); log.rotation.z = Math.PI / 2;
      }
      plank([1.05, .09, .36], [width / 2 + .46, .41, depth * .30], m.wood, home);
      for (const xx of [width / 2 + .13, width / 2 + .79]) plank([.09, .40, .30], [xx, .20, depth * .30], m.timber, home);
      return home;
    }
    const homes = [chalet(-22, -1, 4.0, 3.2, -.14, 0), chalet(-11, -20, 3.3, 2.7, .14, 1), chalet(17, -18, 3.4, 3.0, -.22, 2)];
    group.userData.houses = homes.map(h => ({ x: h.position.x, z: h.position.z }));
    group.userData.clearedTrees = [];
    world.wind = world.wind.filter(tree => {
      const intersects = homes.some(home => {
        const dx = tree.object.position.x - home.position.x, dz = tree.object.position.z - home.position.z;
        const a = home.rotation.y, x = dx * Math.cos(a) - dz * Math.sin(a), z = dx * Math.sin(a) + dz * Math.cos(a);
        return Math.abs(x) < home.userData.footprint[0] / 2 + .7 && Math.abs(z) < home.userData.footprint[1] / 2 + .7;
      });
      if (intersects) {
        group.userData.clearedTrees.push([tree.object.position.x, tree.object.position.z]);
        tree.object.parent?.remove(tree.object);
      }
      return !intersects;
    });

    function path(points, width = .65) {
      const curve = new T.CatmullRomCurve3(points.map(p => V(p[0], 0, p[1])));
      const length = curve.getLength(), steps = Math.ceil(length / .48);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, center = curve.getPointAt(t), tangent = curve.getTangentAt(t);
        const yaw = Math.atan2(tangent.x, tangent.z), spread = .09 * Math.sin(i * 2.1);
        const x = center.x + Math.cos(yaw) * spread, z = center.z - Math.sin(yaw) * spread;
        const y = world.height(x, z);
        if (y < .9) continue;
        const slab = plank([width * (.78 + rand() * .23), .055, .35 + rand() * .12], [x, y + .045, z], i % 4 ? m.stone : m.sill, group, yaw + (rand() - .5) * .17);
        slab.castShadow = false;
        slab.rotation.x = -(world.height(x + tangent.x * .2, z + tangent.z * .2) - world.height(x - tangent.x * .2, z - tangent.z * .2)) / .4;
      }
    }
    path([[-22.3, 1.1], [-20, 2.1], [-17.5, 1.5], [-15, .5], [-13.5, -.5]], .72);
    path([[-10.9, -18.3], [-12.4, -16], [-14.3, -13.6], [-15.6, -8.9]], .57);
    path([[-14.5, -7.7], [-15.0, -3.5], [-13.5, -.5], [-10.2, 1.5], [-7.2, .4]], .65);
    path([[17.0, -15.9], [16.1, -12.6], [13.6, -9.7], [12.1, -8.0], [8.3, -5.5]], .62);
    path([[11.6, -10.1], [10.8, -11.5], [10.5, -12.3]], .63);

    // Low broken terrace edges follow the slope rather than making a garden wall.
    for (const [x, z, length, rotation] of [[-23.0, 1.1, 4.0, -.30], [-13.6, -16.6, 3.0, .38], [15.4, -14.4, 3.2, -.4], [-15.4, 2.1, 2.7, .14]]) {
      for (let i = 0; i < length / .42; i++) {
        const offset = (i * .42 - length / 2), xx = x + Math.cos(rotation) * offset, zz = z + Math.sin(rotation) * offset;
        rock([xx, world.height(xx, zz) + .12, zz], [.27, .18 + rand() * .07, .22]);
      }
      flowers(x - .12, z + .35, 8, .60);
    }
    for (const [x, z] of [[-21, 1.7], [-13.6, -11.6], [-16.4, -4], [-15.2, -.3], [-7.9, 2.1], [12.9, -9.1], [17.8, -15.8]]) {
      flowers(x, z, 7, .56);
      for (let i = 0; i < 4; i++) {
        const xx = x + (rand() - .5) * 1.1, zz = z + (rand() - .5) * .9, y = world.height(xx, zz);
        const leaf = world._mesh(flowerGeo, m.leaf, V(xx, y + .12, zz), group, false); leaf.scale.set(.16, .10, .12);
      }
    }
    return group;
  };
})();
