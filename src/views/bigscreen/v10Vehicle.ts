import * as T from "three";

export function makeVehicle({
  livestock = false,
  metal,
  paint,
  dark,
  glass,
  addDisposable
}: {
  livestock?: boolean;
  metal: T.Material;
  paint: T.Material;
  dark: T.Material;
  glass: T.Material;
  addDisposable: (m: { dispose: () => void }) => void;
}): T.Group {
  const g = new T.Group();
  const wheels: T.Group[] = [];
  const material = (o: T.MeshStandardMaterialParameters) => {
    const m = new T.MeshStandardMaterial(o);
    addDisposable(m);
    return m;
  };
  const rubber = material({ color: "#24282d", roughness: 0.94 });
  const chrome = material({
    color: "#b9c5c9",
    metalness: 0.8,
    roughness: 0.28
  });
  const lamp = material({
    color: "#fff2c9",
    emissive: "#fff1c4",
    emissiveIntensity: 0.65
  });
  const rear = material({
    color: "#9d2823",
    emissive: "#841b16",
    emissiveIntensity: 0.35
  });
  const mesh = (
    geo: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = g
  ) => {
    addDisposable(geo);
    const a = new T.Mesh(geo, m);
    a.position.set(x, y, z);
    a.castShadow = true;
    a.receiveShadow = true;
    parent.add(a);
    return a;
  };
  const box = (
    x: number,
    y: number,
    z: number,
    m: T.Material,
    px: number,
    py: number,
    pz: number,
    p: T.Object3D = g
  ) => mesh(new T.BoxGeometry(x, y, z), m, px, py, pz, p);
  const cylinder = (
    r: number,
    h: number,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    p: T.Object3D = g
  ) =>
    mesh(
      new T.CylinderGeometry(r, r, h, 20).rotateX(Math.PI / 2),
      m,
      x,
      y,
      z,
      p
    );

  box(8.9, 0.32, 2.35, dark, -0.15, 0.94, 0);
  box(8.9, 0.12, 0.14, chrome, -0.15, 1.17, 1.2);
  box(8.9, 0.12, 0.14, chrome, -0.15, 1.17, -1.2);

  const shape = new T.Shape();
  shape.moveTo(-1.2, 0);
  shape.lineTo(1.5, 0);
  shape.lineTo(1.5, 1.45);
  shape.lineTo(0.91, 2.48);
  shape.lineTo(-1.2, 2.48);
  shape.closePath();
  mesh(
    new T.ExtrudeGeometry(shape, {
      depth: 2.45,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.08,
      bevelThickness: 0.06
    }),
    paint,
    2.9,
    1.12,
    -1.225
  );
  box(2.1, 0.16, 2.58, paint, 2.76, 3.65, 0);
  const front = box(0.055, 0.92, 2.12, glass, 4.15, 2.96, 0);
  front.rotation.z = 0.48;

  for (const s of [-1, 1]) {
    box(1.52, 0.87, 0.035, glass, 2.8, 2.99, s * 1.3);
    box(0.035, 1.1, 0.055, chrome, 3.6, 3.02, s * 1.31);
    box(0.36, 0.08, 0.05, chrome, 2.27, 2.28, s * 1.33);
    box(1.05, 0.2, 0.38, dark, 3.32, 1.05, s * 1.4);
    box(0.08, 0.72, 0.08, chrome, 3.8, 2.85, s * 1.45);
    box(0.3, 0.43, 0.12, dark, 3.83, 3.12, s * 1.6);
    box(1.2, 0.1, 0.04, chrome, 2.65, 1.65, s * 1.32);
    box(0.06, 0.06, 0.06, rear, -4.6, 1.1, s * 0.98);
    box(0.42, 0.25, 0.22, lamp, 4.49, 1.65, s * 0.85);
    box(0.18, 0.12, 0.13, rear, 4.43, 2.12, s * 1.12);
    box(2.5, 0.15, 0.09, chrome, -0.8, 0.65, s * 1.35);
    box(0.12, 0.65, 2.6, dark, -3.65, 0.56, 0);
  }
  box(0.13, 0.62, 1.4, dark, 4.46, 2.03, 0);
  for (let i = 0; i < 5; i++) {
    box(0.04, 0.04, 1.26, chrome, 4.54, 1.8 + i * 0.11, 0);
  }
  box(0.22, 0.34, 2.7, metal, 4.52, 1.15, 0);
  box(0.23, 0.34, 0.7, chrome, 4.66, 1.14, 0);

  for (const x of [-3.4, -1.95, 3.3]) {
    for (const s of [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(x, 0.65, s * 1.25);
      g.add(wheel);
      cylinder(0.64, 0.36, rubber, 0, 0, 0, wheel);
      cylinder(0.33, 0.39, chrome, 0, 0, 0, wheel);
      cylinder(0.13, 0.42, dark, 0, 0, 0, wheel);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        box(
          0.075,
          0.075,
          0.025,
          dark,
          Math.cos(a) * 0.23,
          Math.sin(a) * 0.23,
          s * 0.21,
          wheel
        );
      }
      wheels.push(wheel);
      mesh(
        new T.TorusGeometry(0.73, 0.08, 6, 24, Math.PI),
        paint,
        x,
        0.67,
        s * 1.28
      ).rotation.z = 0;
    }
  }

  if (livestock) {
    box(5.55, 0.16, 2.4, metal, -1.55, 1.4, 0);
    box(5.65, 0.17, 2.5, paint, -1.55, 3.7, 0);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        box(5.5, 0.09, 0.08, metal, -1.55, 1.65 + i * 0.42, s * 1.18);
      }
      for (let i = 0; i < 7; i++) {
        box(0.06, 2.25, 0.08, metal, -4.25 + i * 0.9, 2.55, s * 1.18);
      }
    }
    for (const x of [-4.32, 1.22]) {
      box(0.08, 2.1, 2.35, metal, x, 2.6, 0);
      for (let i = 0; i < 4; i++) {
        box(0.08, 0.08, 2.35, chrome, x, 1.8 + i * 0.43, 0);
      }
    }
  } else {
    const body = mesh(
      new T.CylinderGeometry(1.08, 1.08, 5.6, 32).rotateZ(Math.PI / 2),
      metal,
      -1.6,
      2.45,
      0
    );
    body.scale.y = 1.03;
    for (const x of [-4.4, 1.2]) {
      mesh(
        new T.SphereGeometry(1.08, 24, 12).scale(0.3, 1.03, 1),
        metal,
        x,
        2.45,
        0
      );
    }
    for (const x of [-3.5, -0.3]) {
      mesh(
        new T.TorusGeometry(1.11, 0.065, 8, 32).rotateY(Math.PI / 2),
        chrome,
        x,
        2.45,
        0
      );
    }
    for (const x of [-2.8, -0.6]) {
      cylinder(0.33, 0.16, dark, x, 3.59, 0);
      box(0.75, 0.07, 0.7, metal, x, 3.64, 0);
    }
    for (let i = 0; i < 7; i++) {
      box(0.66, 0.07, 0.08, chrome, -4.45, 1.2 + i * 0.38, 0.95);
    }
    const chute = mesh(
      new T.CylinderGeometry(0.13, 0.13, 4.2, 12).rotateZ(-Math.PI / 2),
      metal,
      -1.4,
      3.83,
      0.65
    );
    chute.rotation.y = -0.08;
    box(5.4, 0.06, 0.35, chrome, -1.55, 3.57, -0.7);
  }
  g.userData.wheels = wheels;
  return g;
}
