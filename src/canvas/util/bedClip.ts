import { asNodeId, ownClipOf, worldPoseOf } from '@weasel-js/core';
import { useGardenStore } from '../../store/gardenStore';
import type { DrawCommand } from './weaselLocal';

/**
 * Commands clipped as the kit clips the plants of this bed or zone: to it, unless it lets its plants out,
 * and to whatever it stands on.
 */
export function clippedToBed(parentId: string, children: DrawCommand[]): DrawCommand[] {
  if (children.length === 0) return [];
  const scene = useGardenStore.getState().getScene();
  let commands = children;
  let node = scene.get(asNodeId(parentId));
  while (node) {
    const pose = worldPoseOf(scene, node.id);
    const clip = pose && ownClipOf(node, pose);
    if (clip) commands = [{ kind: 'group', clip, children: commands }];
    node = node.parent ? scene.get(node.parent) : undefined;
  }
  return commands;
}
