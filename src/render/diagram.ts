import type { Body } from "../engine/body";
import { PulleyRope } from "../engine/pulleyRope";
import { Vec2 } from "../engine/vec2";
import type { Simulation } from "../sim/simulation";
import type { Camera } from "./camera";

const INK = "#f6f9fd";
const GOLD = "#ffcf78";
const MINT = "#7ee7c4";

// Draw the textbook annotations in screen pixels so they stay legible on small displays.
export function drawDiagram(ctx: CanvasRenderingContext2D, camera: Camera, dpr: number, sim: Simulation): void {
    const { diagram, world, view } = sim;
    if (!diagram) return;
    const screen = (v: Vec2) => camera.worldToScreen(v);
    const zoom = camera.zoom;
    const size = Math.max(11, Math.min(16, 0.24 * zoom));
    const visible = (b: Body) => b.visible && world.bodies.includes(b);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    function label(text: string, p: Vec2, color = INK, font = size) {
        ctx.font = `600 ${font}px system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(16, 24, 33, 0.65)";
        ctx.strokeText(text, p.x, p.y);
        ctx.fillStyle = color;
        ctx.fillText(text, p.x, p.y);
    }

    function arrow(a: Vec2, b: Vec2, color: string, both = false) {
        const d = b.sub(a).normalize().mul(Math.min(8, a.dist(b) / 3));
        ctx.lineWidth = 2;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        for (const sign of [-1, 1]) {
            const v = d.rotate(sign * 0.48);
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - v.x, b.y - v.y);
            if (both) {
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(a.x + v.x, a.y + v.y);
            }
        }
        ctx.stroke();
    }

    // The bases of the ramps run from vertex 0 to vertex 1, left to right.
    const ramp = diagram.incline;
    if (view.labels && ramp?.shape.type === "polygon" && visible(ramp)) {
        const points = ramp.worldVertices().map(screen);
        for (const i of [0, 1]) {
            const corner = points[i];
            const edge = points[i === 0 ? points.length - 1 : 2].sub(corner);
            const dir = i === 0 ? 1 : -1;
            const angle = Math.atan2(-edge.y, dir * edge.x);
            if (angle <= 0 || angle >= Math.PI / 2 - 1e-5) continue;
            const r = Math.min(45, zoom * 0.56);
            const start = i === 0 ? 0 : Math.PI;
            ctx.strokeStyle = "#aec2d6";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(corner.x, corner.y, r, start, start - dir * angle, i === 0);
            ctx.stroke();
            const at = new Vec2(dir * (r + size * 1.55), 0).rotate(-dir * angle / 2);
            label(`${Math.round(angle * 180 / Math.PI)}°`, corner.add(at));
        }
        if (ramp.friction > 0) label(`μ = ${ramp.friction}`, screen(ramp.pos), "#cfdfef");
    }

    for (const joint of world.joints) {
        if (!(joint instanceof PulleyRope) || !joint.visible) continue;
        for (const e of joint.route) {
            if (!e.radius || !visible(e.body)) continue;
            const center = screen(e.body.toWorld(e.local));
            const radius = zoom * e.radius;
            for (const [scale, color] of [[0.86, "#4b5a6a"], [0.61, "#8494a5"], [0.32, "#24303e"], [0.14, "#d3dde6"]] as const) {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(center.x, center.y, radius * scale, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        if (diagram.labelTensions && view.labels) {
            const [a, b] = joint.polyline();
            label(joint.name, screen(a.add(b).div(2)).add(new Vec2(0, -size * 1.15)), GOLD);
        }
    }

    if (view.labels) {
        for (const [body, symbol] of diagram.masses) {
            if (!visible(body) || body.isStatic) continue;
            const center = screen(body.pos);
            const box = body.aabb()!;
            const mass = `${+body.mass.toPrecision(4)} kg`;
            if (body.shape.type === "circle") {
                label(mass, screen(new Vec2(box.minX, body.pos.y)).sub(new Vec2(size * 2.2, 0)));
                continue;
            }
            const small = (box.maxX - box.minX) * zoom < size * 2.8 || (box.maxY - box.minY) * zoom < size * 2.8;
            if (symbol) label(symbol, center.sub(new Vec2(0, small ? 0 : size * 0.58)), INK, size * 1.23);
            if (small && symbol) label(mass, screen(new Vec2(body.pos.x, box.maxY)).sub(new Vec2(0, size)));
            else label(mass, center.add(new Vec2(0, symbol ? size * 0.7 : 0)), INK, symbol ? size * 0.86 : size);
        }
        const heavy = diagram.clearance;
        const floor = world.getBounds().floor;
        if (heavy && visible(heavy) && floor !== undefined) {
            const bottom = heavy.aabb()!.minY;
            const length = bottom - floor;
            if (length * zoom > 18) {
                const a = screen(new Vec2(heavy.pos.x, bottom));
                const b = screen(new Vec2(heavy.pos.x, floor));
                arrow(a, b, GOLD, true);
                label(`${length.toFixed(2)} m`, a.add(b).div(2).add(new Vec2(size * 2.3, 0)), GOLD);
            }
        }
        const load = diagram.lift;
        if (load && visible(load)) {
            const a = screen(new Vec2(load.aabb()!.maxX, load.pos.y)).add(new Vec2(size, 0));
            const target = world.time === 0 && diagram.targetAcceleration !== undefined;
            const acc = target ? diagram.targetAcceleration! : load.accY;
            if (Math.abs(acc) >= 0.01) {
                const d = new Vec2(0, Math.sign(acc) * size * 1.55);
                arrow(a.add(d), a.sub(d), MINT);
                const reading = `${+Math.abs(acc).toFixed(2)} m/s²`;
                label(target ? `Target ${reading}` : reading, a.add(new Vec2(size * (target ? 4.3 : 3.1), 0)), MINT);
            }
        }
    }

    for (const b of world.bodies) {
        const force = b.appliedForce;
        if (b.isStatic || !b.visible || !force.lenSq()) continue;
        if (view.forces && (!view.selectedOnly || sim.selectedBody === b)) continue;
        const u = force.normalize();
        const dir = new Vec2(u.x, -u.y);
        const push = diagram.push === b;
        const extent = b.shape.type === "circle" ? b.shape.radius : Math.max(...b.worldVertices().map(p => p.sub(b.pos).dot(u)));
        const edge = screen(b.pos).add(dir.mul((extent * zoom + 3) * (push ? -1 : 1)));
        const tail = push ? edge.sub(dir.mul(size * 4)) : edge;
        const tip = push ? edge : edge.add(dir.mul(size * 4));
        arrow(tail, tip, GOLD);
        const offset = Math.abs(u.x) < 0.5 ? new Vec2(size * 3.9, 0) : new Vec2(0, -size * (1.45 + 1.5 * Math.abs(u.y)));
        if (view.labels) label(`F = ${+force.len().toFixed(2)} N`, tail.add(tip).div(2).add(offset), GOLD);
    }
    ctx.restore();
}
