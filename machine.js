"use strict";

class CraneMachine {
  static width = 800;
  static height = 530;
  static floor = 489;
  static chute = 103;
  static startX = 151;
  static endX = 751;
  static idleY = 94;
  static palette = ["#ffb3c7", "#ffcf83", "#aaeadd", "#c9b6ff", "#f4f39a", "#a6d4ff"];
  static font = "900 54px Hiragana";
  static glyphs = new Map();

  constructor(canvas, onAcquire, onStatus) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.onAcquire = onAcquire;
    this.onStatus = onStatus;
    this.engine = Matter.Engine.create({
      enableSleeping: true, positionIterations: 12, velocityIterations: 9,
      constraintIterations: 4,
    });
    this.world = this.engine.world;
    this.letters = [];
    this.grips = new Map();
    this.x = CraneMachine.startX;
    this.y = CraneMachine.idleY;
    this.openness = 1;
    this.elapsed = 0;
    this.frame = this.frame.bind(this);
    const wall = (x, y, w, h) => Matter.Bodies.rectangle(x, y, w, h, {
      isStatic: true, friction: 0.55, restitution: 0,
    });
    this.claws = Array.from({ length: 4 }, () => wall(-200, -200, 40, 9));
    Matter.Composite.add(this.world, [
      wall(400, CraneMachine.floor + 18, 840, 36),
      wall(-13, 240, 26, 600), wall(813, 240, 26, 600),
      wall(400, -232, 840, 20),
      wall(CraneMachine.chute, 374, 12, 230),
      ...this.claws,
    ]);
  }

  static glyph(character) {
    if (this.glyphs.has(character)) return this.glyphs.get(character);
    const mask = document.createElement("canvas");
    const resolution = 66;
    mask.width = mask.height = resolution;
    const ctx = mask.getContext("2d", { willReadFrequently: true });
    ctx.font = this.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(character, 32, 32);
    const pixels = ctx.getImageData(0, 0, resolution, resolution).data;
    const size = 3;
    const runs = [];
    let previous = new Map();
    // Merge vertically adjacent scanline runs. The compound preserves holes and detached strokes.
    for (let y = 0; y < resolution; y += size) {
      const row = new Map();
      let start = -1;
      for (let x = 0; x <= resolution; x += size) {
        let ink = 0;
        if (x < resolution) {
          for (let dy = 0; dy < size; dy++) {
            for (let dx = 0; dx < size; dx++) {
              ink += pixels[((y + dy) * resolution + x + dx) * 4 + 3];
            }
          }
        }
        if (ink >= 255 * size * size * 0.44) {
          if (start === -1) start = x;
        } else if (start !== -1) {
          const key = start + ":" + x;
          const run = previous.get(key) ?? { x: start, y, w: x - start, h: 0 };
          if (run.h === 0) runs.push(run);
          run.h += size;
          row.set(key, run);
          start = -1;
        }
      }
      previous = row;
    }
    this.glyphs.set(character, runs);
    return runs;
  }

  start(characters) {
    this.letters = characters.map((character, i) => {
      const parts = CraneMachine.glyph(character).map(({ x, y, w, h }) =>
        Matter.Bodies.rectangle(x + w / 2, y + h / 2, w, h));
      const body = Matter.Body.create({
        parts, friction: 0.36, frictionStatic: 0.5, frictionAir: 0.014,
        restitution: 0.06, sleepThreshold: 38,
      });
      return {
        character, body, color: CraneMachine.palette[i % CraneMachine.palette.length],
        origin: { ...body.position }, delivered: false,
      };
    });
    Matter.Composite.add(this.world, this.letters.map(({ body }) => body));
    this.scatter();
    this.lastTime = null;
    this.accumulator = 0;
    this.request = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.request);
    this.request = null;
  }

  setPhase(phase) {
    this.phase = phase;
    this.elapsed = 0;
    this.onStatus(phase);
  }

  scatter() {
    this.x = CraneMachine.startX;
    this.y = CraneMachine.idleY;
    this.openness = 1;
    const order = [...this.letters];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach((letter, i) => {
      const { body } = letter;
      letter.delivered = false;
      Matter.Sleeping.set(body, false);
      Matter.Body.setPosition(body, {
        x: 150 + (i % 10) * 67 + Math.random() * 20,
        y: 365 - Math.floor(i / 10) * 78 + Math.random() * 30,
      });
      Matter.Body.setAngle(body, (Math.random() - 0.5) * 1.6);
      Matter.Body.setVelocity(body, { x: 0, y: 0 });
      Matter.Body.setAngularVelocity(body, 0);
    });
    this.updateClaws(false);
    this.setPhase("settling");
  }

  canDrop() {
    return ["ready", "right", "edge"].includes(this.phase);
  }

  moveRight() {
    if (this.phase !== "ready") return false;
    this.setPhase("right");
    return true;
  }

  stopRight() {
    if (this.phase === "right" || this.phase === "edge") this.drop();
  }

  cancelRight() {
    if (this.phase === "right") this.setPhase("ready");
  }

  drop() {
    if (!this.canDrop()) return;
    const strokes = this.letters.flatMap(({ body }) => body.parts.slice(1));
    const probe = Matter.Bodies.rectangle(this.x, 327, 42, 324);
    const top = Matter.Query.collides(probe, strokes).reduce((highest, collision) => {
      const part = collision.bodyA === probe ? collision.bodyB : collision.bodyA;
      return Math.min(highest, part.bounds.min.y);
    }, CraneMachine.floor);
    this.depth = Math.max(155, Math.min(437, top - 25));
    this.setPhase("down");
  }

  clawPoints(sign) {
    return [
      { x: this.x + sign * 16, y: this.y + 6 },
      { x: this.x + sign * (24 + 22 * this.openness), y: this.y + 34 },
      { x: this.x + sign * (5 + 34 * this.openness), y: this.y + 60 },
    ];
  }

  updateClaws(velocity = true) {
    this.points = [-1, 1].map(sign => this.clawPoints(sign));
    this.points.forEach((points, side) => {
      points.slice(1).forEach((end, i) => {
        const start = points[i];
        const part = this.claws[side * 2 + i];
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        Matter.Body.setAngle(part, 0);
        Matter.Body.scale(part, length / (part.segmentLength ?? 40), 1);
        part.segmentLength = length;
        Matter.Body.setAngle(part, angle);
        Matter.Body.setPosition(part, {
          x: (start.x + end.x) / 2, y: (start.y + end.y) / 2,
        }, velocity);
      });
    });
  }

  attachContacts() {
    const tips = [this.claws[1], this.claws[3]];
    const bodies = this.letters.map(({ body }) => body);
    const contacts = tips.map(tip => new Map(Matter.Query.collides(tip, bodies).map(collision => {
      const stroke = collision.bodyA === tip ? collision.bodyB : collision.bodyA;
      const points = collision.supports.slice(0, collision.supportCount).filter(Boolean);
      const contact = points.length === 2 ? Matter.Vector.mult(Matter.Vector.add(...points), 0.5)
        : points[0] ?? stroke.position;
      return [stroke.parent, contact];
    })));
    for (const { body } of this.letters) {
      if (this.grips.has(body)) continue;
      const left = contacts[0].get(body);
      const right = contacts[1].get(body);
      const betweenClaws = Math.abs(body.position.x - this.x) <= 34 &&
        body.bounds.min.y < this.y + 53 && body.position.y < this.y + 63;
      if (!betweenClaws) continue;
      // A single hook can carry a glyph only when it is underneath its centre of mass.
      const leftSupports = left && left.y >= body.position.y - 3 && left.x <= body.position.x + 7;
      const rightSupports = right && right.y >= body.position.y - 3 && right.x >= body.position.x - 7;
      if (!(left && right) && !leftSupports && !rightSupports) continue;
      const anchors = [left, right].flatMap((point, side) => {
        if (!point) return [];
        const tip = tips[side];
        const offset = Matter.Vector.rotate(Matter.Vector.sub(point, tip.position), -tip.angle);
        return [{ tip, offset }];
      });
      const contact = left && right ? Matter.Vector.mult(Matter.Vector.add(left, right), 0.5)
        : left ?? right;
      const grip = Matter.Constraint.create({
        bodyB: body, pointA: { ...contact }, pointB: Matter.Vector.sub(contact, body.position),
        length: 0, stiffness: left && right ? 0.55 : 0.32, damping: 0.2,
      });
      this.grips.set(body, { grip, anchors, maxStrain: left && right ? 25 : 17 });
      Matter.Sleeping.set(body, false);
      Matter.Composite.add(this.world, grip);
    }
  }

  moveGrips() {
    for (const [body, hold] of this.grips) {
      const points = hold.anchors.map(({ tip, offset }) =>
        Matter.Vector.add(tip.position, Matter.Vector.rotate(offset, tip.angle)));
      const point = points.length === 2 ? Matter.Vector.mult(Matter.Vector.add(...points), 0.5)
        : points[0];
      hold.grip.pointA.x = point.x;
      hold.grip.pointA.y = point.y;
      const anchor = Matter.Constraint.pointBWorld(hold.grip);
      const strain = Matter.Vector.magnitude(Matter.Vector.sub(anchor, hold.grip.pointA));
      if (strain > hold.maxStrain) {
        Matter.Composite.remove(this.world, hold.grip);
        this.grips.delete(body);
      }
    }
  }

  release() {
    for (const letter of this.letters) {
      const hold = this.grips.get(letter.body);
      if (!hold) continue;
      Matter.Composite.remove(this.world, hold.grip);
      letter.delivered = true;
    }
    this.grips.clear();
  }

  step(seconds) {
    this.elapsed += seconds;
    const idleY = CraneMachine.idleY;
    switch (this.phase) {
      case "settling":
        if (this.elapsed >= 1.15) this.setPhase("ready");
        break;
      case "right":
        this.x = Math.min(CraneMachine.endX, this.x + 96 * seconds);
        if (this.x === CraneMachine.endX) this.setPhase("edge");
        break;
      case "down":
        this.y = Math.min(this.depth, this.y + 285 * seconds);
        if (this.y === this.depth) this.setPhase("closing");
        break;
      case "closing":
        this.openness = Math.max(0, 1 - this.elapsed / 0.36);
        if (this.elapsed >= 0.48) this.setPhase("lift");
        break;
      case "lift":
        this.y = Math.max(idleY, this.y - 255 * seconds);
        if (this.y === idleY) this.setPhase("carry");
        break;
      case "carry":
        this.x = Math.max(50, this.x - 385 * seconds);
        if (this.x === 50) {
          this.release();
          this.setPhase("release");
        }
        break;
      case "release":
        this.openness = Math.min(1, this.elapsed * 4);
        if (this.elapsed > 1.45) this.setPhase("return");
        break;
      case "return":
        this.x = Math.min(CraneMachine.startX, this.x + 290 * seconds);
        if (this.x === CraneMachine.startX) this.setPhase("ready");
        break;
    }
    this.updateClaws();
    if (this.phase === "closing" && this.openness < 0.72) this.attachContacts();
    this.moveGrips();
    Matter.Engine.update(this.engine, seconds * 1000);
    for (const letter of [...this.letters]) {
      const { body } = letter;
      if (letter.delivered && body.position.x < CraneMachine.chute - 8 &&
          body.bounds.max.y >= CraneMachine.floor - 12) {
        if (!this.onAcquire(letter.character)) return;
        Matter.Composite.remove(this.world, body);
        this.letters.splice(this.letters.indexOf(letter), 1);
      }
    }
  }

  frame(time) {
    this.lastTime ??= time;
    this.accumulator += Math.min((time - this.lastTime) / 1000, 0.05);
    this.lastTime = time;
    while (this.accumulator >= 1 / 120 && this.request !== null) {
      this.step(1 / 120);
      this.accumulator -= 1 / 120;
    }
    if (this.request !== null) {
      this.draw();
      this.request = requestAnimationFrame(this.frame);
    }
  }

  draw() {
    const ctx = this.context;
    const { width, height, floor, chute } = CraneMachine;
    const background = ctx.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, "#272645");
    background.addColorStop(1, "#15192d");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#9b89b924";
    for (let y = 86; y < floor; y += 24) {
      for (let x = 16; x < width; x += 24) ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = "#100f23";
    ctx.fillRect(0, 259, chute, floor - 259);
    ctx.fillStyle = "#80e4d5";
    ctx.fillRect(chute - 6, 259, 12, floor - 259);
    ctx.fillStyle = "#33867f";
    ctx.fillRect(chute + 2, 259, 4, floor - 259);
    ctx.fillStyle = "#393353";
    ctx.fillRect(0, floor, width, height - floor);
    ctx.fillStyle = "#baa6e4";
    ctx.fillRect(0, floor, width, 3);
    ctx.fillStyle = "#95f5da";
    ctx.font = "bold 19px system-ui";
    ctx.textAlign = "center";
    ctx.fillText("獲得口", 49, floor + 26);
    ctx.fillText("↓", 49, 403);

    if (this.canDrop()) {
      ctx.strokeStyle = "#f6f58e60";
      ctx.setLineDash([4, 10]);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y + 73);
      ctx.lineTo(this.x, floor - 4);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const { body, character, color, origin } of this.letters) {
      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);
      ctx.font = CraneMachine.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#090817";
      ctx.fillText(character, 32 - origin.x, 34 - origin.y);
      ctx.fillStyle = color;
      ctx.fillText(character, 32 - origin.x, 32 - origin.y);
      ctx.restore();
    }

    ctx.fillStyle = "#493e64";
    ctx.fillRect(19, 30, width - 38, 20);
    ctx.fillStyle = "#ad94da";
    ctx.fillRect(19, 34, width - 38, 3);
    ctx.fillStyle = "#d7c5ef";
    ctx.fillRect(this.x - 3, 45, 6, this.y - 45);
    ctx.fillStyle = "#a795d1";
    ctx.beginPath();
    ctx.roundRect(this.x - 24, 25, 48, 31, 9);
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [start, joint, tip] of this.points) {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(joint.x, joint.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = "#221e39";
      ctx.lineWidth = 15;
      ctx.stroke();
      ctx.strokeStyle = "#cebbef";
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    ctx.fillStyle = "#f6f58e";
    ctx.beginPath();
    ctx.roundRect(this.x - 19, this.y - 12, 38, 26, 9);
    ctx.fill();
  }
}
