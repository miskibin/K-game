import type { InstancedBufferAttribute } from 'three';

/** For streams rebuilt from slot zero each frame. Replace a pending range
 * if the previous frame was culled before the renderer consumed it. */
export function uploadPrefix(buffer: InstancedBufferAttribute, count: number) {
  if (!count) return;
  buffer.clearUpdateRanges();
  buffer.addUpdateRange(0, count * buffer.itemSize);
  buffer.needsUpdate = true;
}
