import * as T from "three";

export const guide = {
  Rotor:
    "Three sealed faces sweep changing chamber volumes around the eccentric shaft.",
  "Rotor housing":
    "The curved working surface guides the apex seals and defines the port openings.",
  "Side plate": "Closes the rotor chamber and supports the shaft bearings.",
  Injector:
    "Meters fuel into the port or chamber. Rail pressure and pulse duration determine the delivered mass.",
  "Eccentric shaft": "Converts orbital motion of the rotor into shaft torque.",
  Piston:
    "Gas pressure acts on the crown. The rings seal the chamber and control oil on the bore.",
  "Connecting rod":
    "Transfers force between the piston pin and the crankpin. Obliquity creates cylinder side load.",
  Valve:
    "The cam opens the valve against a spring. The two readings show intake and exhaust lift.",
  "Spark plug":
    "An electrical arc initiates the flame kernel in a spark-ignition chamber.",
  Camshaft:
    "The lobes set valve opening and closing. A four-stroke cam turns once per two crank revolutions.",
  "Cylinder head":
    "Closes the combustion chamber and routes gases through the valve seats.",
  "Cam cover":
    "Keeps oil inside the valvetrain and protects the upper assembly.",
  "Cylinder block":
    "Locates the bores and carries loads from the head to the main bearings.",
  "Oil sump":
    "Collects returning oil. Low inventory can uncover the pickup and reduce film thickness.",
  Crankshaft:
    "Offset journals convert connecting rod force into torque about the main bearings.",
  Flywheel:
    "Rotational inertia stores energy between firing events. The reading covers the equivalent shaft inertia.",
  "Exhaust headers":
    "Route exhaust pulses from the cylinders to a common collector.",
  "Intake runners":
    "Carry charge to each cylinder. Pressure waves affect cylinder filling.",
  "Carbon intake plenum":
    "Distributes intake air and buffers pressure changes between induction events.",
  "Timing drive":
    "Synchronizes crank and cam rotation to keep valve events phased with piston motion.",
  "Accessory drive":
    "Transfers shaft power to auxiliary components through pulleys and a belt.",
};

// Pick world coordinates only while paused. Never feed mesh distances into
// the solver, particularly with the assembly separated.
export function createRuler(scene, canvas, scale) {
  const group = new T.Group();
  scene.add(group);
  const geo = new T.SphereGeometry(0.026, 12, 8);
  const mat = new T.MeshBasicMaterial({
    color: 0xffc25e,
    depthTest: false,
    depthWrite: false,
  });
  const ends = [new T.Mesh(geo, mat), new T.Mesh(geo, mat)];
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({
      color: 0xffdb8b,
      depthTest: false,
      depthWrite: false,
    }),
  );
  for (const item of [...ends, line]) {
    group.add(item);
    item.renderOrder = 100;
    item.frustumCulled = false;
  }
  let count = 0,
    report;
  group.visible = false;
  return {
    get active() {
      return group.visible;
    },
    start(callback) {
      report = callback;
      group.visible = true;
      canvas.style.cursor = "crosshair";
      ends[0].visible = ends[1].visible = line.visible = false;
      count = 0;
      report("Pick two surfaces on the paused model.");
    },
    pick(point, exploded) {
      if (count === 2) this.start(report);
      ends[count].position.copy(point);
      ends[count].visible = true;
      const positions = line.geometry.attributes.position;
      positions.setXYZ(count, point.x, point.y, point.z);
      positions.needsUpdate = true;
      count++;
      if (count === 1) return report("Pick the second surface.");
      line.visible = true;
      report(
        ((ends[0].position.distanceTo(point) * 1000) / scale).toFixed(2) +
          " mm on model" +
          (exploded ? " · includes exploded spacing" : ""),
      );
    },
    clear() {
      if (!group.visible) return;
      group.visible = false;
      canvas.style.cursor = "";
      report("");
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      line.geometry.dispose();
      line.material.dispose();
      group.removeFromParent();
    },
  };
}
