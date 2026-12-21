import * as THREE from 'three';

export interface UpgradedWeaponBuild {
  group: THREE.Group;
  muzzleLocal: THREE.Vector3;
  sightLocalY: number;
}

/**
 * High-craft tactical two-tone semi-automatic pistol mesh in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Ergonomic grip center at (0, -0.01, 0.005) sized (w=0.023m) so 76-bone fingers wrap cleanly around
 * - Open trigger guard window around (0, 0.028, -0.038) so index finger seats inside without clipping solid walls
 */
export function buildUpgradedPistol(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedPistol';

  // Materials
  const slideSteel = new THREE.MeshStandardMaterial({
    color: 0x9aa6b5,
    roughness: 0.26,
    metalness: 0.88,
  });
  const slideDarkFlank = new THREE.MeshStandardMaterial({
    color: 0x2a303a,
    roughness: 0.42,
    metalness: 0.72,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x232832,
    roughness: 0.62,
    metalness: 0.25,
  });
  const gripWoodMat = new THREE.MeshStandardMaterial({
    color: 0x733f22,
    roughness: 0.68,
    metalness: 0.06,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d7e0,
    roughness: 0.18,
    metalness: 0.94,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.9,
    metalness: 0.2,
  });
  const rearDotMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x34d399,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const frontDotMat = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xf97316,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });

  // 1. Ergonomic Angled Pistol Grip (slim 2.2cm alloy frame + 2.5cm across walnut side scales)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.006, 0.006);
  gripGroup.rotation.x = -0.22; // natural forward rake: tang forward (-Z), heel rearward (+Z)

  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.098, 0.039), frameMat);
  gripGroup.add(gripCore);

  // Tapered frontstrap & rounded backstrap spine
  const backSpine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0095, 0.0105, 0.096, 8),
    frameMat
  );
  backSpine.position.set(0, 0, 0.017);
  gripGroup.add(backSpine);

  // Textured warm walnut side grip panels (left & right)
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.076, 0.031), gripWoodMat);
    panel.position.set(sx * 0.0108, 0.002, 0.001);
    gripGroup.add(panel);

    // Three subtle vertical grip serrations on each panel
    for (let i = -1; i <= 1; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.056, 0.0035), frameMat);
      rib.position.set(sx * 0.0124, 0.001, i * 0.0085 + 0.001);
      gripGroup.add(rib);
    }
  }

  // Flared magwell collar & anodized extended magazine basepad
  const magwell = new THREE.Mesh(new THREE.BoxGeometry(0.0235, 0.009, 0.043), frameMat);
  magwell.position.set(0, -0.05, 0.001);
  gripGroup.add(magwell);

  const magPad = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.012, 0.038), slideDarkFlank);
  magPad.position.set(0, -0.058, 0.001);
  gripGroup.add(magPad);

  group.add(gripGroup);

  // 2. Frame Upper Receiver, Beavertail Tang & Underbarrel Picatinny Dust Cover
  const upperFrame = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.017, 0.194), frameMat);
  upperFrame.position.set(0, 0.050, -0.070);
  group.add(upperFrame);

  // Protective beavertail tang extending above grip web
  const beavertail = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.011, 0.028), frameMat);
  beavertail.position.set(0, 0.048, 0.030);
  beavertail.rotation.x = -0.16;
  group.add(beavertail);

  // Picatinny accessory rail notches under dust cover
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.005, 0.068), frameMat);
  railBase.position.set(0, 0.040, -0.125);
  group.add(railBase);
  for (let i = 0; i < 4; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.0195, 0.0035, 0.008), slideDarkFlank);
    lug.position.set(0, 0.037, -0.098 - i * 0.017);
    group.add(lug);
  }

  // Side slide-stop & thumb safety levers
  const safety = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.007, 0.020), slideDarkFlank);
  safety.position.set(0, 0.053, 0.012);
  group.add(safety);

  const slideStop = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.006, 0.030), slideDarkFlank);
  slideStop.position.set(-0.0125, 0.054, -0.038);
  group.add(slideStop);

  // 3. Open Combat Trigger Guard & Curved Chrome Trigger
  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.056), frameMat);
  guardBottom.position.set(0, 0.014, -0.040);
  group.add(guardBottom);

  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.030, 0.005), frameMat);
  guardFront.position.set(0, 0.028, -0.066);
  guardFront.rotation.x = 0.12;
  group.add(guardFront);

  const triggerTop = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.015, 0.0055), chromeMat);
  triggerTop.position.set(0, 0.036, -0.038);
  triggerTop.rotation.x = -0.35;
  group.add(triggerTop);

  const triggerShoe = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.012, 0.005), chromeMat);
  triggerShoe.position.set(0, 0.026, -0.036);
  triggerShoe.rotation.x = 0.38;
  group.add(triggerShoe);

  // 4. CNC Chamfered Brushed-Steel Slide (3-plane octagonal upper profile)
  const slideMain = new THREE.Mesh(new THREE.BoxGeometry(0.0235, 0.018, 0.198), slideSteel);
  slideMain.position.set(0, 0.0675, -0.072);
  group.add(slideMain);

  const slideCrown = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.009, 0.195), slideSteel);
  slideCrown.position.set(0, 0.080, -0.072);
  group.add(slideCrown);

  // 45-degree chamfer bevels joining main slide flanks to crown
  for (const sx of [-1, 1]) {
    const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.195), slideSteel);
    bevel.position.set(sx * 0.0085, 0.0782, -0.072);
    bevel.rotation.z = sx * (Math.PI / 4);
    group.add(bevel);
  }

  // Right-side Ejection Port & Exposed Chrome Barrel Hood
  const ejectionPort = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.011, 0.034), chromeMat);
  ejectionPort.position.set(0.0102, 0.076, -0.066);
  group.add(ejectionPort);

  const chamberTop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.004, 0.034), chromeMat);
  chamberTop.position.set(0.002, 0.0835, -0.066);
  group.add(chamberTop);

  // Rear & Front machined cocking serrations
  for (let i = 0; i < 6; i++) {
    const rSerr = new THREE.Mesh(new THREE.BoxGeometry(0.0246, 0.014, 0.0028), slideDarkFlank);
    rSerr.position.set(0, 0.0675, 0.020 - i * 0.0055);
    rSerr.rotation.x = 0.18;
    group.add(rSerr);
  }
  for (let i = 0; i < 4; i++) {
    const fSerr = new THREE.Mesh(new THREE.BoxGeometry(0.0246, 0.013, 0.0026), slideDarkFlank);
    fSerr.position.set(0, 0.0675, -0.140 - i * 0.0052);
    fSerr.rotation.x = 0.18;
    group.add(fSerr);
  }

  // Exposed Skeletonized Hammer
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.014, 0.012), chromeMat);
  hammer.position.set(0, 0.066, 0.030);
  hammer.rotation.x = 0.42;
  group.add(hammer);

  // 5. Three-Dot Fiber-Optic Combat Iron Sights
  const rearSightBase = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.006, 0.011), slideDarkFlank);
  rearSightBase.position.set(0, 0.0865, 0.016);
  group.add(rearSightBase);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.0048, 0.007, 0.010), slideDarkFlank);
    ear.position.set(sx * 0.0052, 0.090, 0.016);
    group.add(ear);

    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0014, 6, 6), rearDotMat);
    dot.position.set(sx * 0.0052, 0.0905, 0.0212);
    group.add(dot);
  }

  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.0085, 0.012), slideDarkFlank);
  frontPost.position.set(0, 0.0885, -0.159);
  group.add(frontPost);

  const fiberRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0014, 0.0014, 0.013, 6).rotateX(Math.PI / 2),
    frontDotMat
  );
  fiberRod.position.set(0, 0.091, -0.159);
  group.add(fiberRod);

  // 6. Stainless Inner Barrel Crown, Hollow Bore & Guide Rod Plug
  const barrelCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0068, 0.0068, 0.012, 12).rotateX(Math.PI / 2),
    chromeMat
  );
  barrelCrown.position.set(0, 0.070, -0.172);
  group.add(barrelCrown);

  const barrelBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0044, 0.0044, 0.005, 10).rotateX(Math.PI / 2),
    boreMat
  );
  barrelBore.position.set(0, 0.070, -0.1765);
  group.add(barrelBore);

  const recoilPlug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 10).rotateX(Math.PI / 2),
    slideDarkFlank
  );
  recoilPlug.position.set(0, 0.056, -0.170);
  group.add(recoilPlug);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.070, -0.179),
    sightLocalY: 0.094,
  };
}

/**
 * Sleek high-craft AK-47 / AKM rifle mesh in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Ergonomic bakelite grip centered around (0, -0.008, 0.006), w=0.023m
 * - Open trigger guard around (0, 0.026, -0.036)
 * - Curved 30-rd Bakelite banana mag at z = -0.115 (well behind left handguard support!)
 * - Contoured wood lower handguard at z = -0.175 .. -0.320 (clean grip zone z ~ -0.245)
 */
export function buildUpgradedRifle(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedAK47';

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x262c35,
    roughness: 0.36,
    metalness: 0.84,
  });
  const steelMid = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.32,
    metalness: 0.86,
  });
  const chromeBolt = new THREE.MeshStandardMaterial({
    color: 0xaab4c2,
    roughness: 0.22,
    metalness: 0.92,
  });
  const woodStock = new THREE.MeshStandardMaterial({
    color: 0x8f4c22,
    roughness: 0.62,
    metalness: 0.06,
  });
  const woodGrain = new THREE.MeshStandardMaterial({
    color: 0x733a18,
    roughness: 0.68,
    metalness: 0.05,
  });
  const bakeliteMat = new THREE.MeshStandardMaterial({
    color: 0x87381a,
    roughness: 0.52,
    metalness: 0.12,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.9,
    metalness: 0.2,
  });
  const frontPostGlow = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xf97316,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  // 1. Ergonomic Bakelite AK Pistol Grip
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.008, 0.006);
  gripGroup.rotation.x = -0.25; // natural AK forward rake: top tang forward (-Z), heel rearward (+Z)

  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.035), bakeliteMat);
  gripGroup.add(gripCore);

  const gripBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.010, 0.096, 8),
    bakeliteMat
  );
  gripBack.position.set(0, 0, 0.015);
  gripGroup.add(gripBack);

  const gripFerrule = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.010, 0.038), steelDark);
  gripFerrule.position.set(0, 0.046, 0);
  gripGroup.add(gripFerrule);

  const gripCap = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.008, 0.037), steelDark);
  gripCap.position.set(0, -0.050, 0);
  gripGroup.add(gripCap);

  // Subtle grip checkering ribs
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0232, 0.0032, 0.026), woodGrain);
    rib.position.set(0, i * 0.014, 0);
    gripGroup.add(rib);
  }
  group.add(gripGroup);

  // 2. Open Trigger Guard, Curved Trigger & Mag Release Latch
  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.050), steelDark);
  guardBottom.position.set(0, 0.013, -0.038);
  group.add(guardBottom);

  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.024, 0.005), steelDark);
  guardFront.position.set(0, 0.024, -0.062);
  group.add(guardFront);

  const triggerShoe = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.017, 0.005), steelMid);
  triggerShoe.position.set(0, 0.026, -0.036);
  triggerShoe.rotation.x = 0.25;
  group.add(triggerShoe);

  const magLatch = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.015, 0.008), steelMid);
  magLatch.position.set(0, 0.028, -0.072);
  magLatch.rotation.x = -0.22;
  group.add(magLatch);

  // 3. Stamped Steel Receiver & Ribbed Tapered Dust Cover
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.041, 0.204), steelDark);
  receiver.position.set(0, 0.055, -0.070);
  group.add(receiver);

  // Stamped magazine well dimples
  for (const sx of [-1, 1]) {
    const dimple = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.013, 0.028), steelMid);
    dimple.position.set(sx * 0.015, 0.050, -0.114);
    group.add(dimple);
  }

  // Dust cover (chamfered crown + 3 stamped reinforcement ribs)
  const dustBase = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.014, 0.172), steelDark);
  dustBase.position.set(0, 0.081, -0.054);
  group.add(dustBase);

  const dustCrown = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.009, 0.168), steelDark);
  dustCrown.position.set(0, 0.091, -0.054);
  group.add(dustCrown);

  for (let i = 0; i < 3; i++) {
    const dustRib = new THREE.Mesh(new THREE.BoxGeometry(0.0282, 0.005, 0.0045), steelMid);
    dustRib.position.set(0, 0.087, -0.005 - i * 0.032);
    group.add(dustRib);
  }

  // Exposed Chrome Bolt Carrier & Hooked Charging Handle on +X side
  const boltCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.058), chromeBolt);
  boltCarrier.position.set(0.0138, 0.077, -0.092);
  group.add(boltCarrier);

  const chargeStem = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.006, 0.008), chromeBolt);
  chargeStem.position.set(0.020, 0.076, -0.095);
  group.add(chargeStem);

  const chargeKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0045, 0.0045, 0.010, 8),
    chromeBolt
  );
  chargeKnob.position.set(0.026, 0.079, -0.095);
  group.add(chargeKnob);

  // Classic AK Safety Selector Lever on right flank
  const selectorBar = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.009, 0.092), steelMid);
  selectorBar.position.set(0.0155, 0.062, -0.044);
  selectorBar.rotation.x = 0.08;
  group.add(selectorBar);

  // Rear Tangent Leaf Sight Block (gives crisp sightline up to front post)
  const rearSightBlock = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.038), steelDark);
  rearSightBlock.position.set(0, 0.089, -0.155);
  group.add(rearSightBlock);

  for (const sx of [-1, 1]) {
    const notchWall = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.007, 0.014), steelMid);
    notchWall.position.set(sx * 0.0045, 0.100, -0.145);
    group.add(notchWall);
  }

  // 4. Laminated Hardwood AKM Buttstock & Stamped Buttplate
  const stockGroup = new THREE.Group();
  stockGroup.position.set(0, 0.048, 0.032);

  const stockNeck = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.040, 0.056), woodStock);
  stockNeck.position.set(0, 0.002, 0.028);
  stockNeck.rotation.x = 0.08;
  stockGroup.add(stockNeck);

  const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.062, 0.155), woodStock);
  stockBody.position.set(0, -0.014, 0.125);
  stockBody.rotation.x = 0.14;
  stockGroup.add(stockBody);

  const stockTrim = new THREE.Mesh(new THREE.BoxGeometry(0.0272, 0.012, 0.145), woodGrain);
  stockTrim.position.set(0, -0.015, 0.125);
  stockTrim.rotation.x = 0.14;
  stockGroup.add(stockTrim);

  const buttplate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.068, 0.009), steelDark);
  buttplate.position.set(0, -0.025, 0.203);
  buttplate.rotation.x = 0.14;
  stockGroup.add(buttplate);

  group.add(stockGroup);

  // 5. Iconic Curved 30-Round Bakelite Banana Magazine (clears handguard forend by >5cm!)
  const magSegs = [
    { y: 0.016, z: -0.114, rx: -0.10, h: 0.048 },
    { y: -0.026, z: -0.122, rx: -0.26, h: 0.048 },
    { y: -0.066, z: -0.138, rx: -0.44, h: 0.048 },
    { y: -0.102, z: -0.162, rx: -0.60, h: 0.044 },
  ];
  for (const s of magSegs) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.023, s.h, 0.052), bakeliteMat);
    seg.position.set(0, s.y, s.z);
    seg.rotation.x = s.rx;
    group.add(seg);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.025, s.h * 0.96, 0.010), woodGrain);
    spine.position.set(0, s.y, s.z + Math.cos(s.rx) * 0.018);
    spine.rotation.x = s.rx;
    group.add(spine);
  }
  const magBaseplate = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.008, 0.056), steelDark);
  magBaseplate.position.set(0, -0.122, -0.174);
  magBaseplate.rotation.x = -0.62;
  group.add(magBaseplate);

  // 6. Contoured Two-Piece Hardwood Handguard (Grip Zone z = -0.245, rounded edges for clean palm cup)
  const rearFerr = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.010), steelDark);
  rearFerr.position.set(0, 0.066, -0.176);
  group.add(rearFerr);

  const lowerHG = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.138), woodStock);
  lowerHG.position.set(0, 0.054, -0.248);
  group.add(lowerHG);

  // Soft beveled palm swell under lower handguard
  const lowerBelly = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.010, 0.130), woodGrain);
  lowerBelly.position.set(0, 0.039, -0.248);
  group.add(lowerBelly);

  // Upper wooden gas-tube cover
  const upperHG = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.020, 0.134), woodStock);
  upperHG.position.set(0, 0.082, -0.248);
  group.add(upperHG);

  const frontFerr = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.044, 0.012), steelDark);
  frontFerr.position.set(0, 0.068, -0.320);
  group.add(frontFerr);

  // 7. Barrel, Gas Tube, 45° Gas Block, Cleaning Rod, Hooded Front Sight & Slant Muzzle Brake
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0086, 0.0092, 0.282, 10).rotateX(Math.PI / 2),
    steelDark
  );
  barrel.position.set(0, 0.065, -0.312);
  group.add(barrel);

  const gasTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0068, 0.0068, 0.155, 8).rotateX(Math.PI / 2),
    steelDark
  );
  gasTube.position.set(0, 0.086, -0.252);
  group.add(gasTube);

  const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.024), steelDark);
  gasBlock.position.set(0, 0.075, -0.332);
  gasBlock.rotation.x = 0.55;
  group.add(gasBlock);

  const cleaningRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0028, 0.0028, 0.112, 6).rotateX(Math.PI / 2),
    steelMid
  );
  cleaningRod.position.set(0, 0.049, -0.376);
  group.add(cleaningRod);

  // Hooded AK Front Sight Tower
  const sightTowerBase = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.024, 0.022), steelDark);
  sightTowerBase.position.set(0, 0.078, -0.425);
  group.add(sightTowerBase);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.018, 0.014), steelDark);
    ear.position.set(sx * 0.0065, 0.097, -0.425);
    ear.rotation.z = sx * 0.16;
    group.add(ear);
  }

  const frontPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0014, 0.0016, 0.014, 6),
    frontPostGlow
  );
  frontPost.position.set(0, 0.098, -0.425);
  group.add(frontPost);

  // Iconic Slanted AKM Muzzle Compensator
  const muzzleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0108, 0.0102, 0.028, 10).rotateX(Math.PI / 2),
    steelMid
  );
  muzzleBody.position.set(0, 0.065, -0.461);
  group.add(muzzleBody);

  const muzzleBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0054, 0.0054, 0.008, 8).rotateX(Math.PI / 2),
    boreMat
  );
  muzzleBore.position.set(0, 0.065, -0.473);
  group.add(muzzleBore);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.065, -0.476),
    sightLocalY: 0.106,
  };
}

/**
 * Heavy .357 Magnum stainless tactical revolver in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Fluted 6-chamber cylinder with brass cartridge rims visible to shooter
 * - Ventilated full-underlug barrel rib, red-ramp front sight, adjustable rear notch
 */
export function buildUpgradedRevolver(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedRevolver';

  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xc8d2de,
    roughness: 0.22,
    metalness: 0.94,
  });
  const satinSteelMat = new THREE.MeshStandardMaterial({
    color: 0x7b8796,
    roughness: 0.30,
    metalness: 0.88,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x262d37,
    roughness: 0.40,
    metalness: 0.78,
  });
  const rosewoodMat = new THREE.MeshStandardMaterial({
    color: 0x6b2f1c,
    roughness: 0.56,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a841,
    roughness: 0.28,
    metalness: 0.90,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.92,
    metalness: 0.2,
  });
  const redRampMat = new THREE.MeshStandardMaterial({
    color: 0xf87171,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.28,
  });

  // 1. Classic swept-back Magnum rosewood grip
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.008, 0.008);
  gripGroup.rotation.x = -0.34;

  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.102, 0.036), stainlessMat);
  gripGroup.add(gripCore);

  for (const sx of [-1, 1]) {
    const scale = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.088, 0.032), rosewoodMat);
    scale.position.set(sx * 0.0112, -0.002, 0.001);
    gripGroup.add(scale);
    for (let i = -2; i <= 2; i++) {
      const groove = new THREE.Mesh(new THREE.BoxGeometry(0.0014, 0.003, 0.025), darkMetalMat);
      groove.position.set(sx * 0.0135, i * 0.013 - 0.002, 0.001);
      gripGroup.add(groove);
    }
    const medallion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0038, 0.0018, 8).rotateZ(Math.PI / 2),
      brassMat
    );
    medallion.position.set(sx * 0.0134, 0.022, 0.001);
    gripGroup.add(medallion);
  }
  const gripHeel = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.010, 0.039), darkMetalMat);
  gripHeel.position.set(0, -0.052, 0);
  gripGroup.add(gripHeel);
  group.add(gripGroup);

  // 2. Open trigger guard + curved chrome trigger
  const guardBottom = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.048), stainlessMat);
  guardBottom.position.set(0, 0.015, -0.036);
  group.add(guardBottom);

  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.032, 0.005), stainlessMat);
  guardFront.position.set(0, 0.030, -0.058);
  guardFront.rotation.x = 0.14;
  group.add(guardFront);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.006), brassMat);
  trigger.position.set(0, 0.030, -0.035);
  trigger.rotation.x = 0.3;
  group.add(trigger);

  // 3. Heavy stainless receiver frame window (topstrap, recoil shield, bottom rail)
  const recoilShield = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.020), stainlessMat);
  recoilShield.position.set(0, 0.060, -0.016);
  group.add(recoilShield);

  const shieldRound = new THREE.Mesh(
    new THREE.CylinderGeometry(0.020, 0.020, 0.016, 12).rotateX(Math.PI / 2),
    satinSteelMat
  );
  shieldRound.position.set(0, 0.059, -0.024);
  group.add(shieldRound);

  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.011, 0.088), stainlessMat);
  topStrap.position.set(0, 0.082, -0.052);
  group.add(topStrap);

  const craneBase = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.012, 0.064), satinSteelMat);
  craneBase.position.set(0, 0.038, -0.060);
  group.add(craneBase);

  const frameFront = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.046, 0.018), stainlessMat);
  frameFront.position.set(0, 0.060, -0.088);
  group.add(frameFront);

  // Exposed thumb cylinder release latch (left side) & checkered spur hammer
  const cylRelease = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.010, 0.016), darkMetalMat);
  cylRelease.position.set(-0.0145, 0.061, -0.008);
  group.add(cylRelease);

  const hammerBase = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.018, 0.012), satinSteelMat);
  hammerBase.position.set(0, 0.069, 0.001);
  hammerBase.rotation.x = 0.45;
  group.add(hammerBase);

  const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.006, 0.015), darkMetalMat);
  hammerSpur.position.set(0, 0.078, 0.009);
  hammerSpur.rotation.x = -0.25;
  group.add(hammerSpur);

  // 4. Fluted 6-chamber revolving cylinder + 6 visible brass cartridge rims
  const cylGroup = new THREE.Group();
  cylGroup.position.set(0, 0.060, -0.054);
  const cylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0195, 0.0195, 0.048, 12).rotateX(Math.PI / 2),
    stainlessMat
  );
  cylGroup.add(cylinder);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const flute = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 6).rotateX(Math.PI / 2),
      darkMetalMat
    );
    flute.position.set(Math.cos(a) * 0.0185, Math.sin(a) * 0.0185, -0.005);
    cylGroup.add(flute);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0046, 0.0046, 0.006, 8).rotateX(Math.PI / 2),
      brassMat
    );
    rim.position.set(Math.cos(a) * 0.0108, Math.sin(a) * 0.0108, 0.0235);
    cylGroup.add(rim);
  }
  const arborPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.062, 8).rotateX(Math.PI / 2),
    darkMetalMat
  );
  cylGroup.add(arborPin);
  group.add(cylGroup);

  // 5. Heavy 6-inch ventilated full-underlug barrel + ejector rod shroud
  const barrelTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0105, 0.0112, 0.148, 10).rotateX(Math.PI / 2),
    stainlessMat
  );
  barrelTube.position.set(0, 0.072, -0.168);
  group.add(barrelTube);

  const underlug = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.018, 0.142), satinSteelMat);
  underlug.position.set(0, 0.056, -0.164);
  group.add(underlug);

  const topRib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.010, 0.144), stainlessMat);
  topRib.position.set(0, 0.083, -0.166);
  group.add(topRib);

  for (let i = 0; i < 3; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.0042, 0.018), darkMetalMat);
    vent.position.set(0, 0.0825, -0.120 - i * 0.036);
    group.add(vent);
  }

  // Hollow muzzle bore crown
  const bore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0056, 0.0056, 0.008, 10).rotateX(Math.PI / 2),
    boreMat
  );
  bore.position.set(0, 0.072, -0.240);
  group.add(bore);

  // 6. Adjustable rear notch sight + red-ramp front blade
  const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.012), darkMetalMat);
  rearSight.position.set(0, 0.090, -0.018);
  group.add(rearSight);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.006, 0.010), darkMetalMat);
    ear.position.set(sx * 0.0052, 0.094, -0.018);
    group.add(ear);
  }

  const frontRamp = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.022), darkMetalMat);
  frontRamp.position.set(0, 0.092, -0.228);
  group.add(frontRamp);

  const redInsert = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.008, 0.006), redRampMat);
  redInsert.position.set(0, 0.094, -0.217);
  group.add(redInsert);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.072, -0.244),
    sightLocalY: 0.096,
  };
}

/**
 * Compact tactical SMG (MP5/UMP hybrid) in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Open micro red-dot reflex optic on top Picatinny rail
 * - Ribbed vented forend + angled grip stop (left hand sits cleanly outside & under)
 * - Folding skeletal stock & perforated barrel shroud
 */
export function buildUpgradedSMG(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedSMG';

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x202630,
    roughness: 0.36,
    metalness: 0.85,
  });
  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x475261,
    roughness: 0.32,
    metalness: 0.88,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x2c313a,
    roughness: 0.68,
    metalness: 0.14,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc2ccd9,
    roughness: 0.22,
    metalness: 0.94,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.92,
    metalness: 0.2,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.34,
    roughness: 0.08,
    metalness: 0.9,
  });
  const dotMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const fireMarkMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });

  // 1. Ergonomic polymer pistol grip (slim 2.2cm so fingers wrap snugly)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.008, 0.006);
  gripGroup.rotation.x = -0.22;
  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.036), polymerMat);
  gripGroup.add(gripCore);
  const gripSpine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0095, 0.010, 0.094, 8),
    polymerMat
  );
  gripSpine.position.set(0, 0, 0.015);
  gripGroup.add(gripSpine);
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0235, 0.003, 0.024), steelDark);
    rib.position.set(0, i * 0.014, -0.001);
    gripGroup.add(rib);
  }
  group.add(gripGroup);

  // 2. Open trigger guard + selector lever
  const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.048), polymerMat);
  guardBot.position.set(0, 0.014, -0.036);
  group.add(guardBot);
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.024, 0.005), polymerMat);
  guardFront.position.set(0, 0.025, -0.059);
  group.add(guardFront);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.017, 0.005), chromeMat);
  trigger.position.set(0, 0.026, -0.035);
  trigger.rotation.x = 0.25;
  group.add(trigger);
  for (const sx of [-1, 1]) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 6, 6), fireMarkMat);
    dot.position.set(sx * 0.016, 0.050, -0.028);
    group.add(dot);
  }

  // 3. Lower polymer & upper stamped steel receiver
  const lowerRec = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.022, 0.145), polymerMat);
  lowerRec.position.set(0, 0.047, -0.042);
  group.add(lowerRec);

  const upperRec = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.034, 0.215), steelDark);
  upperRec.position.set(0, 0.072, -0.075);
  group.add(upperRec);

  const upperCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0145, 0.212, 10).rotateX(Math.PI / 2),
    gunmetal
  );
  upperCrown.position.set(0, 0.088, -0.075);
  group.add(upperCrown);

  // Right-side ejection port & bolt plate
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.042), chromeMat);
  port.position.set(0.0155, 0.076, -0.072);
  group.add(port);

  // Full-length top Picatinny rail
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.006, 0.175), steelDark);
  railBase.position.set(0, 0.101, -0.078);
  group.add(railBase);
  for (let i = 0; i < 8; i++) {
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.0215, 0.0038, 0.011), gunmetal);
    lug.position.set(0, 0.1055, 0.002 - i * 0.022);
    group.add(lug);
  }

  // 4. Open micro reflex red-dot optic
  const opticMount = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.034), steelDark);
  opticMount.position.set(0, 0.111, -0.056);
  group.add(opticMount);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.026, 0.008), gunmetal);
    post.position.set(sx * 0.0115, 0.128, -0.064);
    group.add(post);
  }
  const hoodTop = new THREE.Mesh(new THREE.BoxGeometry(0.0266, 0.0038, 0.008), gunmetal);
  hoodTop.position.set(0, 0.141, -0.064);
  group.add(hoodTop);
  const lens = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.022, 0.0018), lensMat);
  lens.position.set(0, 0.127, -0.064);
  group.add(lens);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0016, 6, 6), dotMat);
  dot.position.set(0, 0.127, -0.063);
  group.add(dot);

  // 5. Folding tubular skeleton buttstock
  const stockCap = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.044, 0.018), polymerMat);
  stockCap.position.set(0, 0.064, 0.038);
  group.add(stockCap);
  const stockTop = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.012, 0.135), steelDark);
  stockTop.position.set(0, 0.072, 0.112);
  stockTop.rotation.x = 0.08;
  group.add(stockTop);
  const stockBot = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.010, 0.132), steelDark);
  stockBot.position.set(0, 0.044, 0.110);
  stockBot.rotation.x = -0.10;
  group.add(stockBot);
  const buttPad = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.072, 0.014), polymerMat);
  buttPad.position.set(0, 0.048, 0.180);
  group.add(buttPad);

  // 6. Slightly curved 30-rd ribbed magazine (well clear of support hand at z = -0.158!)
  const mag1 = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.068, 0.034), steelDark);
  mag1.position.set(0, 0.006, -0.084);
  mag1.rotation.x = -0.14;
  group.add(mag1);
  const mag2 = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.066, 0.033), gunmetal);
  mag2.position.set(0, -0.052, -0.097);
  mag2.rotation.x = -0.26;
  group.add(mag2);
  const magFloor = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.008, 0.037), steelDark);
  magFloor.position.set(0, -0.085, -0.106);
  magFloor.rotation.x = -0.26;
  group.add(magFloor);

  // 7. Vented tactical handguard + stubby angled foregrip stop + charging handle
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.033, 0.036, 0.106), polymerMat);
  handguard.position.set(0, 0.064, -0.186);
  group.add(handguard);
  for (let i = 0; i < 3; i++) {
    for (const sx of [-1, 1]) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.010, 0.018), steelDark);
      vent.position.set(sx * 0.0165, 0.066, -0.156 - i * 0.028);
      group.add(vent);
    }
  }
  const afg = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.048), steelDark);
  afg.position.set(0, 0.040, -0.172);
  afg.rotation.x = 0.28;
  group.add(afg);

  // Charging handle cocking knob on left side (-X)
  const chargeStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.007, 0.009), chromeMat);
  chargeStem.position.set(-0.021, 0.088, -0.195);
  group.add(chargeStem);

  // 8. Heavy barrel + perforated muzzle shroud + hollow bore
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.0095, 0.080, 10).rotateX(Math.PI / 2),
    steelDark
  );
  barrel.position.set(0, 0.068, -0.266);
  group.add(barrel);

  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0145, 0.056, 12).rotateX(Math.PI / 2),
    gunmetal
  );
  shroud.position.set(0, 0.068, -0.282);
  group.add(shroud);

  const bore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0052, 0.0052, 0.008, 10).rotateX(Math.PI / 2),
    boreMat
  );
  bore.position.set(0, 0.068, -0.309);
  group.add(bore);

  // Low-profile front sight post backing up reflex optic
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.018, 0.012), steelDark);
  frontPost.position.set(0, 0.095, -0.228);
  group.add(frontPost);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.068, -0.312),
    sightLocalY: 0.128,
  };
}

/**
 * Tactical 12-gauge pump-action shotgun in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Ergonomic grip w=0.023m, open trigger guard, side-saddle 4-shell carrier with red/brass shells
 * - Ghost-ring rear sight + orange fiber-optic front bead + heat shield + twin barrel/tube clamp
 * - Contoured flat-bottom ribbed pump forend centered at (0, 0.026, -0.258) for ZERO hand/thumb clipping
 */
export function buildUpgradedShotgun(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedShotgun';

  const steelBlued = new THREE.MeshStandardMaterial({
    color: 0x222730,
    roughness: 0.34,
    metalness: 0.86,
  });
  const steelTrim = new THREE.MeshStandardMaterial({
    color: 0x4c5664,
    roughness: 0.30,
    metalness: 0.88,
  });
  const chromeBolt = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    roughness: 0.20,
    metalness: 0.94,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x2b2d34,
    roughness: 0.72,
    metalness: 0.12,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x7c4320,
    roughness: 0.62,
    metalness: 0.06,
  });
  const shellRedMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.45,
    metalness: 0.1,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a841,
    roughness: 0.28,
    metalness: 0.9,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x090b0f,
    roughness: 0.94,
    metalness: 0.15,
  });
  const fiberOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xfb923c,
    emissive: 0xf97316,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });
  const safetyRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.4,
  });

  // 1. Slim ergonomic pistol grip (matches tuned rifle/pistol grip seat)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.008, 0.006);
  gripGroup.rotation.x = -0.24;
  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.036), polymerMat);
  gripGroup.add(gripCore);
  const gripBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0095, 0.010, 0.094, 8),
    polymerMat
  );
  gripBack.position.set(0, 0, 0.015);
  gripGroup.add(gripBack);
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0235, 0.0032, 0.025), walnutMat);
    rib.position.set(0, i * 0.014, 0);
    gripGroup.add(rib);
  }
  group.add(gripGroup);

  // 2. Open trigger guard, curved trigger & red safety cross-bolt
  const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.048), steelBlued);
  guardBot.position.set(0, 0.013, -0.036);
  group.add(guardBot);
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.025, 0.005), steelBlued);
  guardFront.position.set(0, 0.024, -0.059);
  group.add(guardFront);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.005), chromeBolt);
  trigger.position.set(0, 0.026, -0.035);
  trigger.rotation.x = 0.28;
  group.add(trigger);
  const safetyPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.003, 0.028, 8).rotateZ(Math.PI / 2),
    safetyRedMat
  );
  safetyPin.position.set(0, 0.035, -0.015);
  group.add(safetyPin);

  // 3. Tactical rounded receiver + chrome bolt ejection port + buttstock
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.046, 0.165), steelBlued);
  receiver.position.set(0, 0.056, -0.088);
  group.add(receiver);

  const recCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0155, 0.0155, 0.164, 10).rotateX(Math.PI / 2),
    steelTrim
  );
  recCrown.position.set(0, 0.072, -0.088);
  group.add(recCrown);

  // Right-side gleaming chrome bolt / ejection port
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.016, 0.062), chromeBolt);
  port.position.set(0.0155, 0.064, -0.094);
  group.add(port);

  // Left-side tactical 4-shell carrier saddle (red hulls + brass bases!)
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.092), polymerMat);
  saddle.position.set(-0.018, 0.056, -0.088);
  group.add(saddle);
  for (let i = 0; i < 4; i++) {
    const z = -0.056 - i * 0.021;
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.036, 8), shellRedMat);
    hull.position.set(-0.0235, 0.056, z);
    group.add(hull);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0076, 0.0076, 0.010, 8), brassMat);
    base.position.set(-0.0235, 0.036, z);
    group.add(base);
  }

  // Rear fixed shotgun buttstock + rubber recoil pad
  const stockNeck = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.042, 0.058), walnutMat);
  stockNeck.position.set(0, 0.046, 0.020);
  stockNeck.rotation.x = 0.14;
  group.add(stockNeck);
  const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.072, 0.145), walnutMat);
  stockBody.position.set(0, 0.026, 0.114);
  stockBody.rotation.x = 0.18;
  group.add(stockBody);
  const recoilPad = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.076, 0.016), polymerMat);
  recoilPad.position.set(0, 0.013, 0.188);
  recoilPad.rotation.x = 0.18;
  group.add(recoilPad);

  // 4. Top Picatinny rail + ghost-ring rear sight + bright orange fiber-optic front bead
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.0055, 0.112), steelBlued);
  rail.position.set(0, 0.088, -0.072);
  group.add(rail);
  const ghostBase = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.014), steelTrim);
  ghostBase.position.set(0, 0.092, -0.028);
  group.add(ghostBase);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.011, 0.010), steelBlued);
    wing.position.set(sx * 0.006, 0.098, -0.028);
    group.add(wing);
  }

  // 5. Heavy 12-gauge barrel + perforated heat shield + full-length magazine tube + steel clamp
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0118, 0.0124, 0.365, 12).rotateX(Math.PI / 2),
    steelBlued
  );
  barrel.position.set(0, 0.062, -0.348);
  group.add(barrel);

  // Perforated heat shield along top half of barrel
  const heatShield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0145, 0.195, 10, 1, false, -Math.PI * 0.5, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
    steelTrim
  );
  heatShield.position.set(0, 0.064, -0.275);
  group.add(heatShield);
  for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.005, 0.014), boreMat);
    slot.position.set(0, 0.072, -0.198 - i * 0.028);
    group.add(slot);
  }

  // Tubular 6-shell magazine underbarrel
  const magTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0106, 0.0106, 0.312, 10).rotateX(Math.PI / 2),
    steelBlued
  );
  magTube.position.set(0, 0.036, -0.322);
  group.add(magTube);
  const magCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0118, 0.0118, 0.018, 10).rotateX(Math.PI / 2),
    steelTrim
  );
  magCap.position.set(0, 0.036, -0.482);
  group.add(magCap);

  // Twin steel barrel-to-tube clamp
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.044, 0.016), steelTrim);
  clamp.position.set(0, 0.049, -0.448);
  group.add(clamp);

  // Wide recessed 12-gauge hollow bore + front bead sight
  const muzzleBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0086, 0.0086, 0.010, 12).rotateX(Math.PI / 2),
    boreMat
  );
  muzzleBore.position.set(0, 0.062, -0.528);
  group.add(muzzleBore);

  const beadBase = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.009, 0.016), steelBlued);
  beadBase.position.set(0, 0.077, -0.510);
  group.add(beadBase);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0030, 8, 8), fiberOrangeMat);
  bead.position.set(0, 0.083, -0.510);
  group.add(bead);

  // 6. Contoured ribbed pump forend (clean ergonomic palm zone centered at y=0.026, z=-0.258)
  const pumpGroup = new THREE.Group();
  pumpGroup.name = 'ShotgunPumpForend';
  pumpGroup.userData.isPump = true;
  pumpGroup.position.set(0, 0.030, -0.258);

  const pumpCore = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.128), walnutMat);
  pumpGroup.add(pumpCore);
  const pumpBelly = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.009, 0.124), polymerMat);
  pumpBelly.position.set(0, -0.019, 0);
  pumpGroup.add(pumpBelly);
  for (let i = -4; i <= 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0345, 0.028, 0.0055), polymerMat);
    rib.position.set(0, -0.002, i * 0.013);
    pumpGroup.add(rib);
  }
  const pumpCapF = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.034, 0.008), steelBlued);
  pumpCapF.position.set(0, 0, -0.066);
  pumpGroup.add(pumpCapF);
  const pumpCapR = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.034, 0.008), steelBlued);
  pumpCapR.position.set(0, 0, 0.066);
  pumpGroup.add(pumpCapR);

  group.add(pumpGroup);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.062, -0.533),
    sightLocalY: 0.094,
  };
}

/**
 * Precision .338 tactical bolt-action sniper rifle in weaponSocket space:
 * - Forward: -Z, Up: +Y, Right: +X
 * - Matches the Arctic-white / brushed-silver chassis, flared telescopic scope, straight box mag,
 *   triangular buttstock cutout, and chunky slotted muzzle brake from the wheel icon.
 * - Includes animated `SniperBoltHandle` group for crisp bolt-cycle actuation after every shot.
 */
export function buildUpgradedSniper(): UpgradedWeaponBuild {
  const group = new THREE.Group();
  group.name = 'UpgradedSniper';

  const chassisWhite = new THREE.MeshStandardMaterial({
    color: 0x181b22,
    roughness: 0.56,
    metalness: 0.24,
  });
  const chassisShade = new THREE.MeshStandardMaterial({
    color: 0x282e38,
    roughness: 0.44,
    metalness: 0.46,
  });
  const silverSteel = new THREE.MeshStandardMaterial({
    color: 0x3b4352,
    roughness: 0.30,
    metalness: 0.84,
  });
  const darkGunmetal = new THREE.MeshStandardMaterial({
    color: 0x1b2029,
    roughness: 0.38,
    metalness: 0.82,
  });
  const darkPolymer = new THREE.MeshStandardMaterial({
    color: 0x0e1015,
    roughness: 0.84,
    metalness: 0.08,
  });
  const chromeBolt = new THREE.MeshStandardMaterial({
    color: 0xb8c2d0,
    roughness: 0.20,
    metalness: 0.92,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x07080b,
    roughness: 0.95,
    metalness: 0.12,
  });
  const scopeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e40af,
    emissive: 0x0284c7,
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.90,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  // 1. Ergonomic White Tactical Pistol Grip (slim 2.2cm width for clean 76-bone wrap)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, -0.008, 0.006);
  gripGroup.rotation.x = -0.24;

  const gripCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.036), chassisWhite);
  gripGroup.add(gripCore);
  const gripBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0095, 0.010, 0.094, 8),
    chassisShade
  );
  gripBack.position.set(0, 0, 0.015);
  gripGroup.add(gripBack);
  for (let i = -2; i <= 2; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.0234, 0.003, 0.024), darkPolymer);
    rib.position.set(0, i * 0.014, 0);
    gripGroup.add(rib);
  }
  const gripBase = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.008, 0.038), darkPolymer);
  gripBase.position.set(0, -0.050, 0);
  gripGroup.add(gripBase);
  group.add(gripGroup);

  // 2. Open Trigger Guard & Match Curved Trigger
  const guardBot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.0045, 0.048), darkGunmetal);
  guardBot.position.set(0, 0.013, -0.036);
  group.add(guardBot);
  const guardFront = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.025, 0.005), darkGunmetal);
  guardFront.position.set(0, 0.024, -0.059);
  group.add(guardFront);
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.018, 0.005), chromeBolt);
  trigger.position.set(0, 0.026, -0.035);
  trigger.rotation.x = 0.25;
  group.add(trigger);

  // 3. Sculpted White Precision Chassis Receiver & Sleek Contoured Forend
  const receiverLower = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.030, 0.220), chassisWhite);
  receiverLower.position.set(0, 0.050, -0.068);
  group.add(receiverLower);

  const receiverBevel = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.205), chassisShade);
  receiverBevel.position.set(0, 0.069, -0.068);
  group.add(receiverBevel);

  // Upper tubular steel action / receiver bridge
  const upperAction = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.185, 10).rotateX(Math.PI / 2),
    silverSteel
  );
  upperAction.position.set(0, 0.072, -0.066);
  group.add(upperAction);

  // Right-side ejection port recess & gleaming chrome bolt body
  const portWindow = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.048), boreMat);
  portWindow.position.set(0.0125, 0.073, -0.076);
  group.add(portWindow);

  const boltSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.048, 8).rotateX(Math.PI / 2),
    chromeBolt
  );
  boltSleeve.position.set(0.004, 0.073, -0.076);
  group.add(boltSleeve);

  // Interactive Bolt-Action Handle Assembly (cycles on every shot!)
  const boltHandle = new THREE.Group();
  boltHandle.name = 'SniperBoltHandle';
  boltHandle.position.set(0, 0.072, -0.038);
  const boltArm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0055, 0.007), silverSteel);
  boltArm.position.set(0.018, -0.004, 0);
  boltArm.rotation.z = -0.35;
  boltHandle.add(boltArm);
  const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 8, 8), darkPolymer);
  boltKnob.position.set(0.030, -0.010, 0);
  boltHandle.add(boltKnob);
  group.add(boltHandle);

  // Sleek white tactical forend (left support hand seats cleanly at z=-0.238, well ahead of mag!)
  const forendMain = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.026, 0.175), chassisWhite);
  forendMain.position.set(0, 0.051, -0.244);
  group.add(forendMain);
  const forendBelly = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.008, 0.168), chassisShade);
  forendBelly.position.set(0, 0.036, -0.244);
  group.add(forendBelly);
  const forendNose = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.020, 0.022), darkGunmetal);
  forendNose.position.set(0, 0.049, -0.335);
  forendNose.rotation.x = 0.28;
  group.add(forendNose);

  // Straight vertical 5-round detachable steel box magazine (z = -0.095, clears handguard!)
  const magHousing = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.064, 0.056), silverSteel);
  magHousing.position.set(0, 0.004, -0.095);
  group.add(magHousing);
  for (const sx of [-1, 1]) {
    const magRib = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.050, 0.010), darkGunmetal);
    magRib.position.set(sx * 0.0122, 0.002, -0.095);
    group.add(magRib);
  }
  const magFloor = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.008, 0.062), darkPolymer);
  magFloor.position.set(0, -0.030, -0.095);
  group.add(magFloor);

  // 4. Sculpted White Buttstock with Dark Cutout Window & Rubber Recoil Pad (matches icon!)
  const stockNeck = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.038, 0.065), chassisWhite);
  stockNeck.position.set(0, 0.048, 0.048);
  group.add(stockNeck);

  const stockTopStrut = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.132), chassisWhite);
  stockTopStrut.position.set(0, 0.054, 0.138);
  group.add(stockTopStrut);

  const stockLowerStrut = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.130), chassisWhite);
  stockLowerStrut.position.set(0, 0.008, 0.142);
  stockLowerStrut.rotation.x = 0.16;
  group.add(stockLowerStrut);

  // Dark cutout cavity between top & lower buttstock struts (matches triangle hole in icon)
  const stockCutoutCore = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, 0.068), darkPolymer);
  stockCutoutCore.position.set(0, 0.032, 0.138);
  group.add(stockCutoutCore);

  const stockRearBridge = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.072, 0.032), chassisWhite);
  stockRearBridge.position.set(0, 0.030, 0.194);
  group.add(stockRearBridge);

  const cheekComb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.009, 0.088), chassisShade);
  cheekComb.position.set(0, 0.067, 0.146);
  group.add(cheekComb);

  const recoilPad = new THREE.Mesh(new THREE.BoxGeometry(0.029, 0.076, 0.018), darkPolymer);
  recoilPad.position.set(0, 0.030, 0.214);
  group.add(recoilPad);

  // 5. Elevated Picatinny Rail, Billet Mount Rings & Flared Precision Telescopic Scope
  const scopeRail = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.009, 0.136), darkGunmetal);
  scopeRail.position.set(0, 0.086, -0.068);
  group.add(scopeRail);

  for (const rz of [-0.032, -0.104]) {
    const ringBase = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.018, 0.018), silverSteel);
    ringBase.position.set(0, 0.100, rz);
    group.add(ringBase);
    const ringCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0175, 0.0175, 0.016, 10).rotateX(Math.PI / 2),
      darkGunmetal
    );
    ringCollar.position.set(0, 0.128, rz);
    group.add(ringCollar);
  }

  // Main 30mm silver-gunmetal optical scope tube
  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0145, 0.132, 12).rotateX(Math.PI / 2),
    silverSteel
  );
  scopeTube.position.set(0, 0.128, -0.068);
  group.add(scopeTube);

  // Rear flared ocular bell + hollow torus bezel + unobstructed sapphire optical lens (ZERO coplanar Z-fighting)
  const ocularBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0215, 0.0145, 0.040, 12).rotateX(Math.PI / 2),
    silverSteel
  );
  ocularBell.position.set(0, 0.128, 0.012);
  group.add(ocularBell);
  const ocularRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0228, 0.0228, 0.008, 12).rotateX(Math.PI / 2),
    darkGunmetal
  );
  ocularRing.position.set(0, 0.128, 0.031);
  group.add(ocularRing);
  const ocularBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.0195, 0.0038, 8, 16),
    darkPolymer
  );
  ocularBezel.position.set(0, 0.128, 0.037);
  group.add(ocularBezel);
  const rearGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.0185, 16),
    scopeGlassMat
  );
  rearGlass.position.set(0, 0.128, 0.0375);
  group.add(rearGlass);

  // Front flared objective bell + hollow torus bezel + sapphire objective lens
  const objectiveCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0145, 0.0252, 0.048, 12).rotateX(Math.PI / 2),
    silverSteel
  );
  objectiveCone.position.set(0, 0.128, -0.151);
  group.add(objectiveCone);
  const objectiveHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0255, 0.0255, 0.024, 12).rotateX(Math.PI / 2),
    silverSteel
  );
  objectiveHood.position.set(0, 0.128, -0.184);
  group.add(objectiveHood);
  const objectiveBezel = new THREE.Mesh(
    new THREE.TorusGeometry(0.0228, 0.0038, 8, 16),
    darkPolymer
  );
  objectiveBezel.position.set(0, 0.128, -0.197);
  group.add(objectiveBezel);
  const frontGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.0218, 16),
    scopeGlassMat
  );
  frontGlass.rotation.y = Math.PI;
  frontGlass.position.set(0, 0.128, -0.1975);
  group.add(frontGlass);

  // Elevation & Windage Scope Turrets
  const turretTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 10),
    darkGunmetal
  );
  turretTop.position.set(0, 0.146, -0.068);
  group.add(turretTop);
  const turretSide = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.014, 10).rotateZ(Math.PI / 2),
    darkGunmetal
  );
  turretSide.position.set(0.017, 0.128, -0.068);
  group.add(turretSide);

  // 6. Long Heavy Precision Free-Floated Barrel & Chunky Slotted Rectangular Muzzle Brake
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0092, 0.0112, 0.452, 12).rotateX(Math.PI / 2),
    darkGunmetal
  );
  barrel.position.set(0, 0.072, -0.382);
  group.add(barrel);

  // Tactical gunmetal barrel fluting ribs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0032, 0.250), chassisShade);
    flute.position.set(Math.cos(a) * 0.009, 0.072 + Math.sin(a) * 0.009, -0.455);
    group.add(flute);
  }

  // Distinct chunky rectangular/slotted sniper muzzle brake
  const brakeBody = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.029, 0.050), darkGunmetal);
  brakeBody.position.set(0, 0.072, -0.630);
  group.add(brakeBody);
  const brakeTopBevel = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.005, 0.048), silverSteel);
  brakeTopBevel.position.set(0, 0.088, -0.630);
  group.add(brakeTopBevel);
  for (const sx of [-1, 1]) {
    const portSlot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.013, 0.028), boreMat);
    portSlot.position.set(sx * 0.0155, 0.072, -0.630);
    group.add(portSlot);
  }
  const muzzleBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0068, 0.0068, 0.010, 10).rotateX(Math.PI / 2),
    boreMat
  );
  muzzleBore.position.set(0, 0.072, -0.653);
  group.add(muzzleBore);

  return {
    group,
    muzzleLocal: new THREE.Vector3(0, 0.072, -0.658),
    sightLocalY: 0.128,
  };
}
