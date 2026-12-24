import type { World } from "../engine/world";
import type { Body } from "../engine/body";
import type { SceneFile } from "../sim/sceneIO";

// Optional teaching overlays, tied to the actual bodies of a freshly built experiment.
export interface Diagram<T = Body> {
    masses: [T, string?][];
    incline?: T;
    push?: T;
    clearance?: T;
    lift?: T;
    targetAcceleration?: number;
    labelTensions?: boolean;
}

export interface Scene {
    name: string;
    // initial camera: center in meters, pixels per meter, and the size of the scene in meters (to fit small screens)
    view: { x: number; y: number; zoom: number; w: number; h: number };
    build(world: World): Diagram | void;
    startPaused?: boolean;
    // set for scenes saved by the user (they can be deleted and exported); built-in scenes have none
    data?: SceneFile;
}
