import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { GAME_DPR_CAP, createAdaptiveRenderRatio } from '@/game/render-quality';
import { waterDropMaterial } from '@/game/jump/render3d';

function fakeRenderer() {
  return { setPixelRatio: vi.fn() };
}

describe('phone game rendering', () => {
  it('caps a 3x phone canvas at 1.5x without changing its CSS size', () => {
    const renderer = fakeRenderer();
    const quality = createAdaptiveRenderRatio(renderer, 3);
    expect(GAME_DPR_CAP).toBe(1.5);
    expect(quality.ratio()).toBe(1.5);
    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(1.5);
  });

  it('lowers resolution only after sustained slow frames, then restores it carefully', () => {
    const renderer = fakeRenderer();
    const quality = createAdaptiveRenderRatio(renderer, 3);
    quality.frame(0);
    for (let i = 1; i <= 39; i++) quality.frame(i * 34);
    expect(quality.ratio()).toBe(1.5);
    quality.frame(40 * 34);
    expect(quality.ratio()).toBe(1.25);

    let time = 40 * 34;
    for (let i = 0; i < 239; i++) { time += 16; quality.frame(time); }
    expect(quality.ratio()).toBe(1.25);
    time += 16; quality.frame(time);
    expect(quality.ratio()).toBe(1.5);
  });

  it('ignores a background-tab gap and never goes below one physical pixel per CSS pixel', () => {
    const renderer = fakeRenderer();
    const quality = createAdaptiveRenderRatio(renderer, 1);
    quality.frame(10);
    quality.frame(5000);
    for (let i = 1; i <= 100; i++) quality.frame(5000 + i * 34);
    expect(quality.ratio()).toBe(1);
    expect(renderer.setPixelRatio).toHaveBeenCalledTimes(1);
  });

  it('draws water as a lightweight transparent material, without a second transmission scene pass', () => {
    const material = waterDropMaterial();
    expect(material).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(material).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(material.transparent).toBe(true);
    expect(material.opacity).toBe(0.9);
    material.dispose();
  });
});
