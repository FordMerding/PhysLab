import type { Body } from "../engine/body";
import { DistanceJoint } from "../engine/joints";
import { PulleyRope, type RouteElement } from "../engine/pulleyRope";
import { polygon } from "../engine/shapes";
import { Vec2 } from "../engine/vec2";
import type { World } from "../engine/world";
import type { Diagram, Scene } from "./scene";

const TEAL = "#078e9f";
const RED = "#e73646";
const SLATE = "#667789";
const SUPPORT = "#394756";
const STEEL = "#95a5b5";
const CORD = "#f5b35f";
const A = 37 * Math.PI / 180;
const B = Math.PI / 2 - A;
const along = (angle: number) => new Vec2(Math.cos(angle), Math.sin(angle));

// Place a block by the point of contact halfway along its lower face.
function block(world: World, name: string, mass: number, color: string, foot: Vec2,
               w: number, h: number, angle = 0, friction = 0): Body {
    const p = foot.add(along(angle).perp().mul(h / 2));
    return world.addBox({ name, mass, color, x: p.x, y: p.y, w, h, angle, friction, restitution: 0 });
}

function ramp(world: World, points: Vec2[], friction: number): Body {
    const shape = polygon(points);
    // polygon() centres its vertices on the centroid. Restore the specified world coordinates.
    const p = points[0].sub(shape.vertices[0]);
    return world.addBody(shape, {
        name: "Incline", x: p.x, y: p.y, static: true, color: SUPPORT, friction, restitution: 0,
    });
}

function wheel(world: World, p: Vec2, radius: number, mass?: number): Body {
    return world.addCircle({
        name: mass ? "Movable pulley" : "Fixed pulley", static: mass === undefined, mass,
        x: p.x, y: p.y, radius, color: STEEL, friction: 0, restitution: 0,
    });
}

function end(body: Body, local = Vec2.ZERO): RouteElement {
    return { body, local, radius: 0, wrap: 0 };
}

function around(body: Body, wrap: -1 | 1): RouteElement {
    if (body.shape.type !== "circle") throw new Error("Expected a pulley wheel");
    return { body, local: Vec2.ZERO, radius: body.shape.radius, wrap };
}

function rope(world: World, name: string, ...route: RouteElement[]): void {
    const joint = world.addJoint(new PulleyRope(route));
    joint.name = name;
    joint.color = CORD;
    joint.lineWidth = 0.04;
}

// Both the horizontal and sloping strands pass through the centres of the blocks.
// The axle lies at the intersection of the two lines offset inward by the wheel radius.
function tableAndSlope(world: World, height: number, width: number, h: number, r: number, mu: number) {
    const corner = new Vec2(0, height);
    const incline = ramp(world, [
        new Vec2(-width, 0), new Vec2(height / Math.tan(A), 0), corner, new Vec2(-width, height),
    ], mu);
    const offset = h / 2 - r;
    const pulley = wheel(world, corner.add(new Vec2(offset * Math.tan(A / 2), offset)), r);
    return { corner, incline, pulley };
}

function threeBlocks(world: World): Diagram {
    const h = 0.76, r = 0.22, mu = 0.1, width = 4.25;
    const { corner, incline, pulley } = tableAndSlope(world, 3, width, h, r, mu);
    world.addBox({ name: "Bracket", x: -width - 0.1, y: corner.y, w: 0.45, h: 0.12, angle: -A, static: true, color: SLATE });
    const left = wheel(world, new Vec2(-width - 0.47 + r, corner.y + h / 2 - r), r);
    const k = block(world, "K", 1, TEAL, new Vec2(left.pos.x - r, 0.72), 0.68, 1.02);
    const l = block(world, "L", 8, RED, new Vec2(-width / 2, corner.y), 1.22, h, 0, mu);
    const m = block(world, "M", 5, SLATE, corner.add(along(-A).mul(2.45)), 1.18, h, -A, mu);
    rope(world, "K – L", end(k), around(left, -1), end(l));
    rope(world, "L – M", end(l), around(pulley, -1), end(m));
    return { incline, masses: [[k, "K"], [l, "L"], [m, "M"]] };
}

function oppositeSlopes(world: World): Diagram {
    const h = 0.86, r = 0.25, mu = 0.25;
    const top = new Vec2(0, 3.75);
    const incline = ramp(world, [new Vec2(-top.y / Math.tan(A), 0), new Vec2(top.y / Math.tan(B), 0), top], mu);
    // The two face normals are perpendicular (37° + 53° = 90°).
    const offset = along(A).perp().add(along(-B).perp()).mul(h / 2 - r);
    const pulley = wheel(world, top.add(offset), r);
    const k = block(world, "K", 5, TEAL, top.sub(along(A).mul(3.65)), 1.18, h, A, mu);
    const l = block(world, "L", 1, RED, top.add(along(-B).mul(2.78)), 1.05, h, -B, mu);
    rope(world, "T", end(k), around(pulley, -1), end(l));
    return { incline, masses: [[k, "K"], [l, "L"]], labelTensions: true };
}

function horizontalPush(world: World): Diagram {
    const h = 1;
    const { corner, incline, pulley } = tableAndSlope(world, 3.55, 4.2, h, 0.28, 0);
    // The bracket stops the pushed block from climbing over the small wheel.
    world.addBox({ name: "Bracket", x: -0.28, y: corner.y + 0.25, w: 0.1, h: 0.5, static: true, color: STEEL, restitution: 0 });
    const a = block(world, "Table block", 2, TEAL, new Vec2(-2.05, corner.y), 1.26, h);
    const b = block(world, "Slope block", 4, RED, corner.add(along(-A).mul(3.1)), 1.35, h, -A);
    a.appliedForce = new Vec2(6, 0);
    rope(world, "T", end(a), around(pulley, -1), end(b));
    return { incline, masses: [[a], [b]], push: a };
}

function uphillPull(world: World): Diagram {
    const up = along(A);
    const top = up.mul(7.4);
    const incline = ramp(world, [Vec2.ZERO, new Vec2(top.x, 0), top], 0);
    const a = block(world, "m₁", 2, RED, up.mul(1.55), 1.1, 0.98, A);
    const b = block(world, "m₂", 3, TEAL, up.mul(3.96), 1.24, 0.98, A);
    b.appliedForce = up.mul(40);
    const link = world.addJoint(new DistanceJoint(a, b, { mode: "max", length: a.pos.dist(b.pos) }));
    link.name = "T";
    link.color = CORD;
    link.lineWidth = 0.04;
    // Stop the train at the end of the track while the pull remains applied.
    const stop = top.add(up.perp().mul(0.29));
    world.addBox({ name: "End stop", static: true, x: stop.x, y: stop.y, w: 0.1, h: 0.58, angle: A, color: STEEL, restitution: 0 });
    return { incline, masses: [[a, "m₁"], [b, "m₂"]] };
}

function suspendedWheel(world: World, y: number, r: number): Body {
    world.addBox({ name: "Ceiling", static: true, x: 0, y: y + r + 0.4, w: 3.2, h: 0.16, color: STEEL });
    world.addBox({ name: "Bracket", static: true, x: 0, y: y + (r + 0.4) / 2, w: 0.09, h: r + 0.4, color: SLATE });
    return wheel(world, new Vec2(0, y), r);
}

function fallingWeight(world: World): Diagram {
    const r = 0.56;
    const pulley = suspendedWheel(world, 3.85, r);
    const a = block(world, "Light mass", 1.5, TEAL, new Vec2(-r, 1.25), 0.68, 0.68);
    const b = block(world, "Heavy mass", 2.5, RED, new Vec2(r, 1.25), 0.68, 0.68);
    rope(world, "T", end(a), around(pulley, -1), end(b));
    return { masses: [[a], [b]], clearance: b };
}

function liftingLoad(world: World): Diagram {
    const r = 0.62;
    const fixed = suspendedWheel(world, 6.1, r);
    const movable = wheel(world, new Vec2(-r / 2, 2.45), r / 2, 2);
    const load = world.addBody(polygon([
        new Vec2(-0.84, -0.2), new Vec2(-0.58, -0.5), new Vec2(0.58, -0.5), new Vec2(0.84, -0.2),
        new Vec2(0.84, 0.2), new Vec2(0.58, 0.5), new Vec2(-0.58, 0.5), new Vec2(-0.84, 0.2),
    ]), { name: "Load", x: movable.pos.x, y: 0.86, mass: 50, color: SLATE, restitution: 0 });
    const sling = world.addJoint(new DistanceJoint(movable, load, { length: movable.pos.dist(load.pos), mode: "max" }));
    sling.name = "Sling";
    sling.color = STEEL;
    sling.lineWidth = 0.08;
    // An ideal free end needs a small dynamic body so the force can be applied and edited.
    const targetAcceleration = 2;
    const pull = (load.mass + movable.mass) * (-world.gravity.y + targetAcceleration) / 2;
    const handle = world.addCircle({
        name: "Free end", x: r, y: 4.45, radius: 0.075, mass: 0.001, color: CORD, restitution: 0,
        appliedForce: new Vec2(0, -pull),
    });
    rope(world, "T", end(handle), around(fixed, 1), around(movable, 1), end(fixed));
    return { masses: [[load], [movable]], lift: load, targetAcceleration };
}

function horizontalTackle(world: World): Diagram {
    // The two ropes share a very light axle. Resolve the coupled tensions before advancing it.
    world.iterations = 100;
    world.relaxIterations = 50;
    world.substeps = 6;
    const y = 3.5;
    world.addBox({ name: "Table", x: -3.4, y: y / 2, w: 6.8, h: y, static: true, color: SUPPORT, friction: 0 });
    const wall = world.addBox({ name: "Wall", x: -6.72, y: y + 1, w: 0.16, h: 2, static: true, color: STEEL });
    const a = block(world, "m₁", 1, TEAL, new Vec2(-4.98, y), 1.56, 1);
    const r = 0.48;
    const axleY = a.pos.y + r;
    const movable = wheel(world, new Vec2(-2.06, axleY), r, 0.01);
    // Support the axle's small numerical mass without exerting any horizontal force.
    world.addBox({ name: "Pulley guide", x: -1.15, y: a.pos.y - 0.03, w: 2.3, h: 0.06, static: true, color: SLATE, friction: 0, restitution: 0 });
    const fixed = wheel(world, new Vec2(0.12, axleY - 0.56), 0.56);
    const b = block(world, "m₂", 6, RED, new Vec2(fixed.pos.x + 0.56, 0.93), 1, 1.4);
    rope(world, "T₁", end(wall, wall.toLocal(new Vec2(wall.pos.x, axleY + r))), around(movable, -1), end(a));
    rope(world, "T₂", end(movable), around(fixed, -1), end(b));
    return { masses: [[a, "m₁"], [b, "m₂"]], labelTensions: true };
}

function problem(name: string, x: number, y: number, w: number, h: number, build: (world: World) => Diagram): Scene {
    return {
        name, startPaused: true,
        view: { x, y, w, h, zoom: 650 / Math.max(w, h) },
        build(world) {
            world.setBounds({ floor: 0 });
            return build(world);
        },
    };
}

export const mechanicsProblems: Scene[] = [
    problem("1. Three blocks", -0.65, 1.92, 10.3, 5.3, threeBlocks),
    problem("2. Opposite slopes", -1.05, 2.12, 9.2, 5.6, oppositeSlopes),
    problem("3. Horizontal push", 0.1, 2.28, 10.3, 6, horizontalPush),
    problem("4. Uphill pull", 2.87, 2.55, 7.6, 6.6, uphillPull),
    problem("5. Atwood drop", 0, 2.45, 5.6, 6, fallingWeight),
    problem("6. Pulley lift", 0, 3.6, 6, 8.6, liftingLoad),
    problem("7. Horizontal tackle", -2.8, 2.8, 9.4, 6.8, horizontalTackle),
];
