import { test } from "node:test";
import assert from "node:assert/strict";
import { Vec2 } from "../src/engine/vec2";
import { World } from "../src/engine/world";
import { PulleyRope } from "../src/engine/pulleyRope";
import { scenes } from "../src/scenes";
import { mechanicsProblems } from "../src/scenes/mechanicsProblems";
import { Simulation } from "../src/sim/simulation";
import { parseScene, parseSceneText, sceneFromData, serializeScene } from "../src/sim/sceneIO";

const g = 9.81;
const sin = Math.sin(37 * Math.PI / 180);
const cos = Math.cos(37 * Math.PI / 180);

function near(actual: number, expected: number, tolerance = 0.002) {
    assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${actual} vs ${expected}`);
}

// The reference equations describe the interval before the first impact.
function run(number: number) {
    const world = new World();
    mechanicsProblems[number - 1].build(world);
    const body = (name: string) => world.bodies.find(b => b.name === name)!;
    const tension = (name: string) => (world.joints.find(j => j.name === name) as PulleyRope).tension();
    const start = new Map(world.bodies.map(b => [b, b.pos]));
    for (let i = 0; i < 30; i++) world.stepOnce();
    return { world, body, tension, start };
}

test("the seven diagrams open paused and reset to fresh bodies", () => {
    const sim = new Simulation(scenes);
    assert.equal(mechanicsProblems.length, 7);
    for (const scene of mechanicsProblems) {
        assert.ok(sim.scenes.includes(scene));
        sim.loadScene(scene);
        const first = sim.diagram!.masses[0][0];
        assert.ok(sim.paused);
        sim.paused = false;
        sim.frame(0.1);
        assert.ok(first.vel.len() > 0);
        sim.reset();
        assert.ok(sim.paused);
        assert.equal(sim.world.time, 0);
        assert.notEqual(sim.diagram!.masses[0][0], first);
    }
    sim.loadScene(scenes[0]);
    assert.equal(sim.diagram, null);
});

test("1. K rises as L slides right and M slides down against friction", () => {
    const { body, tension } = run(1);
    const a = g * (5 * sin - 1 - 0.1 * (8 + 5 * cos)) / 14;
    near(body("K").accY, a);
    near(body("L").accX, a);
    near(body("M").accY, -a * sin);
    near(tension("K – L"), g + a);
    near(tension("L – M"), 5 * (g * sin - 0.1 * g * cos - a));
});

test("2. friction acts on both faces of the 37° / 53° incline", () => {
    const { body, tension } = run(2);
    const a = g * (5 * sin - cos - 0.25 * (5 * cos + sin)) / 6;
    near(body("K").accX, -a * cos);
    near(body("L").accY, a * cos);
    near(tension("T"), g * (cos + 0.25 * sin) + a);
});

test("3. the horizontal 6 N push assists the descending mass", () => {
    const { body, tension } = run(3);
    const a = (6 + 4 * g * sin) / 6;
    near(body("Table block").accX, a);
    near(body("Slope block").accY, -a * sin);
    near(tension("T"), 2 * a - 6);
});

test("4. the 40 N pull is parallel to the incline and accelerates both masses", () => {
    const { body } = run(4);
    const a = 40 / 5 - g * sin;
    for (const name of ["m₁", "m₂"]) {
        near(body(name).accX, a * cos);
        near(body(name).accY, a * sin);
    }
});

test("5. Atwood drop starts 1.25 m above the floor and lands at the predicted time", () => {
    const { world, body, start } = run(5);
    const heavy = body("Heavy mass");
    const bottom0 = start.get(heavy)!.y - heavy.pos.y + heavy.aabb()!.minY;
    near(bottom0, 1.25, 1e-10);
    const a = (2.5 - 1.5) * g / (2.5 + 1.5);
    near(heavy.accY, -a);
    near(body("Light mass").accY, a);
    while (heavy.aabb()!.minY > 1e-6 && world.time < 2) world.stepOnce();
    assert.ok(Math.abs(world.time - Math.sqrt(2 * 1.25 / a)) <= world.fixedDt);
});

test("6. two strands lift the 50 kg load and 2 kg pulley at 2 m/s²", () => {
    const { body, tension } = run(6);
    const pull = (50 + 2) * (g + 2) / 2;
    near(body("Free end").appliedForce.y, -pull);
    near(tension("T"), pull);
    near(body("Load").accY, 2);
    near(body("Movable pulley").accY, 2);
    near(body("Free end").vy, -2 * body("Load").vy);
});

test("7. two distinct ropes give a 2:1 travel ratio and a 1:2 tension ratio", () => {
    const { body, tension, start } = run(7);
    const a = body("m₁"), b = body("m₂");
    const fall = 6 * g / (6 + 4 * 1);
    near(a.accX, 2 * fall);
    near(b.accY, -fall);
    near(a.pos.x - start.get(a)!.x, 2 * (start.get(b)!.y - b.pos.y));
    near(tension("T₁"), 2 * fall);
    near(tension("T₂"), 4 * fall);
});

test("constant force persists across substeps and stays separate from contact forces", () => {
    const world = new World();
    world.gravity = Vec2.ZERO;
    const b = world.addCircle({ radius: 0.2, mass: 2, appliedForce: new Vec2(6, -4) });
    for (let i = 0; i < 120; i++) world.stepOnce();
    near(b.vx, 3, 1e-10);
    near(b.vy, -2, 1e-10);
    assert.equal(b.constraintForceX, 0);
    const file = serializeScene(world, "Force", scenes[0].view);
    assert.deepEqual(file.bodies[0].appliedForce, [6, -4]);
    file.bodies[0].appliedForce = [Infinity, 0];
    assert.throws(() => parseScene(file), /applied force/);
});

test("annotations follow the restored bodies, even after deleting a mass", () => {
    const sim = new Simulation(scenes);
    for (const scene of mechanicsProblems) {
        sim.loadScene(scene);
        const data = serializeScene(sim.world, scene.name, scene.view, sim.diagram);
        const copy = sceneFromData(parseSceneText(JSON.stringify(data)));
        sim.loadScene(copy);
        assert.ok(sim.paused);
        assert.deepEqual(serializeScene(sim.world, copy.name, copy.view, sim.diagram), data);
        const before = sim.diagram!.masses;
        sim.world.removeBody(before[0][0]);
        const changed = serializeScene(sim.world, scene.name, scene.view, sim.diagram);
        assert.equal(changed.diagram!.masses.length, before.length - 1);
        assert.doesNotThrow(() => parseScene(changed));
        changed.diagram!.masses.push([9999]);
        assert.throws(() => parseScene(changed), /diagram body/);
    }
});
