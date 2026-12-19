import { test } from "node:test";
import assert from "node:assert/strict";
import { Animator, Easing, damp, dampAngle, Clips } from "../../client/animation/animation.js";

test("easing functions start at 0 and end at 1", () => {
  for (const [name, fn] of Object.entries(Easing)) {
    assert.ok(Math.abs(fn(0)) < 1e-9, name + "(0)");
    assert.ok(Math.abs(fn(1) - 1) < 1e-9, name + "(1)");
  }
});

test("animator tweens properties over time and resolves", async () => {
  const anim = new Animator();
  const obj = { x: 0, y: 10 };
  const tw = anim.tween(obj, { x: 100 }, { duration: 1, easing: Easing.linear });
  anim.update(0.5);
  assert.equal(obj.x, 50);
  assert.equal(obj.y, 10);
  anim.update(0.6);
  assert.equal(obj.x, 100);
  assert.equal(anim.active, 0);
  await tw.promise;
});

test("a new tween on the same property replaces the old one", () => {
  const anim = new Animator();
  const o = { x: 0 };
  anim.tween(o, { x: 10 }, { duration: 1, easing: Easing.linear });
  anim.update(0.5);
  anim.tween(o, { x: 0 }, { duration: 1, easing: Easing.linear });
  anim.update(1);
  assert.equal(o.x, 0);
});

test("damp converges and is frame-rate independent", () => {
  let a = 0, b = 0;
  for (let i = 0; i < 60; i++) a = damp(a, 10, 5, 1 / 60);
  for (let i = 0; i < 30; i++) b = damp(b, 10, 5, 1 / 30);
  assert.ok(Math.abs(a - b) < 1e-9);
  assert.ok(dampAngle(3.1, -3.1, 50, 1) > 3.1 || dampAngle(3.1, -3.1, 50, 1) < -3.0, "takes the short way around");
  assert.ok(Clips.walk(0.1).bodyY >= 0);
});
