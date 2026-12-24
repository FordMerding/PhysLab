import { Vec2 } from "../engine/vec2";
import { circle, polygonSize, scalePolygon } from "../engine/shapes";
import type { Body } from "../engine/body";
import type { Rope } from "../engine/rope";
import { DistanceJoint, PinJoint, PulleyJoint, SpringJoint, type Joint } from "../engine/joints";
import { PulleyRope } from "../engine/pulleyRope";
import type { Simulation } from "../sim/simulation";
import { el } from "./dom";
import { button, checkbox, colorField, info, numberField, section, select, textField, type Control } from "./widgets";

const DEG = 180 / Math.PI;

interface Content {
    element: HTMLElement;
    update(): void;
}

const num = (v: number, digits = 2): string => v.toFixed(digits);
const vec = (x: number, y: number, unit: string): string => `${num(x)}, ${num(y)} ${unit}`;
const mag = (x: number, y: number): number => Math.hypot(x, y);

function bodyContent(sim: Simulation, body: Body, onListChange: () => void): Content {
    const root = el("div");

    const header = section("Object");
    const name = textField("Name", body.name, (v) => {
        body.name = v || body.name;
        onListChange();
    });
    const color = colorField("Color", body.color, (v) => {
        body.color = v;
        onListChange();
    });
    header.body.append(name.element, color.element);

    // live values that are also editable
    const motion = section("Position and velocity");
    const x = numberField({ label: "X", value: 0, step: 0.05, unit: "m", onChange: (v) => (body.pos = new Vec2(v, body.pos.y)) });
    const y = numberField({ label: "Y", value: 0, step: 0.05, unit: "m", onChange: (v) => (body.pos = new Vec2(body.pos.x, v)) });
    const angle = numberField({ label: "Angle", value: 0, step: 1, unit: "°", onChange: (v) => (body.angle = v / DEG) });
    const vx = numberField({ label: "Velocity X", value: 0, step: 0.05, unit: "m/s", onChange: (v) => (body.vx = v) });
    const vy = numberField({ label: "Velocity Y", value: 0, step: 0.05, unit: "m/s", onChange: (v) => (body.vy = v) });
    const omega = numberField({ label: "Ang. velocity", value: 0, step: 0.05, unit: "rad/s", onChange: (v) => (body.angVel = v) });
    motion.body.append(x.element, y.element, angle.element, vx.element, vy.element, omega.element);

    const props = section("Properties");
    const mass = numberField({
        label: "Mass",
        value: body.nominalMass,
        step: 0.1,
        min: 0.001,
        unit: "kg",
        onChange: (v) => {
            body.setMass(v);
            onListChange();
        },
    });
    const isStatic = checkbox("Static", body.isStatic, (v) => {
        body.setStatic(v);
        onListChange();
    });
    const sizeFields: Array<Control<number>> = [];
    const shape = body.shape;
    if (shape.type === "circle") {
        sizeFields.push(numberField({ label: "Radius", value: shape.radius, step: 0.01, min: 0.01, unit: "m", onChange: (v) => body.setShape(circle(v)) }));
    } else if (shape.type === "polygon") {
        const size = (): { w: number; h: number } => polygonSize(body.shape as typeof shape);
        sizeFields.push(
            numberField({
                label: "Width",
                value: size().w,
                step: 0.01,
                min: 0.01,
                unit: "m",
                onChange: (v) => body.setShape(scalePolygon(body.shape as typeof shape, v / size().w, 1)),
            }),
            numberField({
                label: "Height",
                value: size().h,
                step: 0.01,
                min: 0.01,
                unit: "m",
                onChange: (v) => body.setShape(scalePolygon(body.shape as typeof shape, 1, v / size().h)),
            })
        );
    }
    const friction = numberField({ label: "Friction", value: body.friction, step: 0.01, min: 0, max: 5, onChange: (v) => (body.friction = v) });
    const restitution = numberField({ label: "Restitution", value: body.restitution, step: 0.01, min: 0, max: 1, onChange: (v) => (body.restitution = v) });
    const advanced = section("Damping", true);
    const linDamp = numberField({ label: "Lin. damping", value: body.linearDamping, step: 0.05, min: 0, unit: "1/s", onChange: (v) => (body.linearDamping = v) });
    const angDamp = numberField({ label: "Ang. damping", value: body.angularDamping, step: 0.05, min: 0, unit: "1/s", onChange: (v) => (body.angularDamping = v) });
    props.body.append(mass.element, isStatic.element, ...sizeFields.map((f) => f.element), friction.element, restitution.element);
    advanced.body.append(linDamp.element, angDamp.element);

    const dynamics = section("Forces");
    const initial = body.appliedForce;
    let direction = Math.atan2(initial.y, initial.x);
    const apply = (magnitude: number) => {
        body.appliedForce = new Vec2(magnitude, 0).rotate(direction);
    };
    const applied = numberField({
        label: "Applied force", value: initial.len(), min: 0, max: 1e6, step: 0.01, unit: "N", onChange: apply,
    });
    const heading = numberField({
        label: "Direction", value: direction * DEG, step: 0.1, unit: "°",
        onChange: (v) => {
            direction = v / DEG;
            apply(body.appliedForce.len());
        },
    });
    const weight = info("Weight");
    const contact = info("Contacts & joints");
    const net = info("Net force");
    dynamics.body.append(applied.element, heading.element, weight.element, contact.element, net.element);

    const remove = button(
        "Delete object",
        () => {
            sim.world.removeBody(body);
            sim.clearSelection();
            onListChange();
        },
        "danger"
    );
    root.append(header.element, motion.element, props.element, advanced.element, dynamics.element, remove);

    return {
        element: root,
        update(): void {
            const g = sim.world.gravity;
            x.set(body.pos.x);
            y.set(body.pos.y);
            angle.set(body.angle * DEG);
            vx.set(body.vx);
            vy.set(body.vy);
            omega.set(body.angVel);

            mass.set(body.nominalMass);
            isStatic.set(body.isStatic);
            friction.set(body.friction);
            restitution.set(body.restitution);
            linDamp.set(body.linearDamping);
            angDamp.set(body.angularDamping);
            const s = body.shape;
            if (s.type === "circle") sizeFields[0]?.set(s.radius);
            else if (s.type === "polygon") {
                const size = polygonSize(s);
                sizeFields[0]?.set(size.w);
                sizeFields[1]?.set(size.h);
            }

            const wx = body.mass * g.x;
            const wy = body.mass * g.y;
            const cx = body.smoothForceX;
            const cy = body.smoothForceY;
            weight.set(`${vec(wx, wy, "N")}  (${num(mag(wx, wy))})`);
            contact.set(`${vec(cx, cy, "N")}  (${num(mag(cx, cy))})`);
            const force = body.isStatic ? Vec2.ZERO : body.appliedForce;
            const nx = wx + cx + force.x;
            const ny = wy + cy + force.y;
            net.set(`${vec(nx, ny, "N")}  (${num(mag(nx, ny))})`);
        },
    };
}

function ropeContent(sim: Simulation, rope: Rope, onListChange: () => void): Content {
    const root = el("div");
    const header = section("Rope");
    const name = textField("Name", rope.name, (v) => {
        rope.name = v || rope.name;
        onListChange();
    });
    const nodes = info("Nodes");
    const rest = info("Rest length");
    const length = info("Current length");
    const stretch = info("Stretch");
    const total = info("Total mass");
    header.body.append(name.element, nodes.element, rest.element, length.element, stretch.element, total.element);

    const props = section("Properties");
    const nodeMass = numberField({ label: "Node mass", value: rope.nodeMass, step: 0.01, min: 0.001, unit: "kg", onChange: (v) => rope.setNodeMass(v) });
    const friction = numberField({ label: "Friction", value: rope.friction, step: 0.01, min: 0, max: 5, onChange: (v) => rope.setFriction(v) });
    const damping = numberField({ label: "Damping", value: rope.damping, step: 1, min: 0, max: 500, unit: "1/s", onChange: (v) => rope.setDamping(v) });
    props.body.append(nodeMass.element, friction.element, damping.element);
    const remove = button(
        "Delete rope",
        () => {
            rope.removeFrom(sim.world);
            sim.clearSelection();
            onListChange();
        },
        "danger"
    );
    root.append(header.element, props.element, remove);

    return {
        element: root,
        update(): void {
            nodes.set(String(rope.nodes.length));
            rest.set(`${num(rope.restLength)} m`);
            length.set(`${num(rope.currentLength())} m`);
            stretch.set(`${num(rope.stretch() * 100, 1)} cm`);
            total.set(`${num(rope.nodeMass * rope.nodes.length)} kg`);
            nodeMass.set(rope.nodeMass);
            friction.set(rope.friction);
            damping.set(rope.damping);
        },
    };
}

const MODES: Array<"fixed" | "max" | "min"> = ["fixed", "max", "min"];

function jointContent(sim: Simulation, joint: Joint, onListChange: () => void): Content {
    const root = el("div");
    const header = section("Joint");
    const name = textField("Name", joint.name, (v) => {
        joint.name = v || joint.name;
        onListChange();
    });
    const [a, b] = joint.connects();
    const between = info("Connects");
    between.set(`${a.name} ↔ ${b.name}`);
    const separation = info("Distance");
    header.body.append(name.element, between.element, separation.element);

    const props = section("Properties");
    let tension: ReturnType<typeof info> | null = null;
    const controls: Array<{ set(): void }> = [];

    if (joint instanceof DistanceJoint) {
        const mode = select("Type", ["Rod (fixed)", "Max (rope-like)", "Min (strut)"], MODES.indexOf(joint.mode), (i) => (joint.mode = MODES[i]));
        const length = numberField({ label: "Length", value: joint.length, step: 0.01, min: 0.01, unit: "m", onChange: (v) => (joint.length = v) });
        props.body.append(mode.element, length.element);
        controls.push({ set: () => length.set(joint.length) });
        tension = info("Tension");
    } else if (joint instanceof SpringJoint) {
        const rest = numberField({ label: "Rest length", value: joint.restLength, step: 0.01, min: 0, unit: "m", onChange: (v) => (joint.restLength = v) });
        const k = numberField({ label: "Stiffness", value: joint.stiffness, step: 10, min: 0.1, unit: "N/m", onChange: (v) => (joint.stiffness = v) });
        const c = numberField({ label: "Damping", value: joint.damping, step: 0.5, min: 0, unit: "N·s/m", onChange: (v) => (joint.damping = v) });
        props.body.append(rest.element, k.element, c.element);
        controls.push({ set: () => (rest.set(joint.restLength), k.set(joint.stiffness), c.set(joint.damping)) });
        tension = info("Tension");
    } else if (joint instanceof PulleyRope) {
        const length = numberField({ label: "Rope length", value: joint.length, step: 0.01, min: 0.01, unit: "m", onChange: (v) => (joint.length = v) });
        const wheels = joint.route.filter((e) => e.radius > 0).length;
        props.body.append(
            el("div", "row info", `An ideal rope over ${wheels} pulley${wheels === 1 ? "" : "s"}: no mass, no stretch, no friction.`),
            length.element
        );
        controls.push({ set: () => length.set(joint.length) });
        tension = info("Tension");
    } else if (joint instanceof PulleyJoint) {
        const length = numberField({ label: "Rope length", value: joint.length, step: 0.01, min: 0.01, unit: "m", onChange: (v) => (joint.length = v) });
        props.body.append(
            el("div", "row info", joint.ratio === 2 ? "An ideal rope with a movable pulley: the handle moves twice as far as the load." : "An ideal rope over a fixed pulley: no mass, no stretch, no friction."),
            length.element
        );
        controls.push({ set: () => length.set(joint.length) });
        tension = info("Tension");
    } else if (joint instanceof PinJoint) {
        props.body.append(el("div", "row info", "A hinge keeps both bodies joined at one point; rotation stays free."));
    }
    if (tension) props.body.append(tension.element);

    const remove = button(
        "Delete joint",
        () => {
            sim.world.removeJoint(joint);
            sim.clearSelection();
            onListChange();
        },
        "danger"
    );
    root.append(header.element, props.element, remove);

    return {
        element: root,
        update(): void {
            separation.set(`${num(joint.separation(), 3)} m`);
            for (const c of controls) c.set();
            if (tension && (joint instanceof DistanceJoint || joint instanceof SpringJoint)) {
                tension.set(`${num(-joint.force(), 1)} N`); // negative = compression
            } else if (tension && (joint instanceof PulleyJoint || joint instanceof PulleyRope)) {
                tension.set(`${num(joint.tension(), 2)} N`);
            }
        },
    };
}

// Right-hand panel; shows whatever is selected in the simulation.
export function createInspector(sim: Simulation, onListChange: () => void, onClose: () => void) {
    const root = el("div", "panel inspector hidden");
    const title = el("div", "panel-title");
    const close = el("button", "close", "×");
    close.type = "button";
    close.title = "Close the inspector (the selection stays)";
    close.addEventListener("click", onClose);
    title.append(el("span", "", "Inspector"), close);
    const body = el("div", "panel-body");
    root.append(title, body);

    let content: Content | null = null;

    const rebuild = (): void => {
        content = null;
        if (sim.selectedBody) content = bodyContent(sim, sim.selectedBody, onListChange);
        else if (sim.selectedRope) content = ropeContent(sim, sim.selectedRope, onListChange);
        else if (sim.selectedJoint) content = jointContent(sim, sim.selectedJoint, onListChange);
        root.classList.toggle("hidden", content === null);
        body.replaceChildren(...(content ? [content.element] : []));
        content?.update();
    };

    return {
        element: root,
        rebuild,
        // the inspector is only shown when it was asked for (or opens by itself, if that is switched on)
        setShown(shown: boolean): void {
            root.classList.toggle("dismissed", !shown);
        },
        update(): void {
            content?.update();
        },
    };
}
