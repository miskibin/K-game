import assert from 'node:assert/strict';
import { test } from 'node:test';
import { depositAt } from '../client/src/deposit.ts';
import { ORES, ROCKS, useMap } from '../shared/map.ts';

test('a click on a free deposit asks for its building, a taken one does not', () => {
  useMap('realm'); const rock = ROCKS[0], ore = ORES[0];
  assert.equal(depositAt({ x: rock.x + 3, z: rock.z }, [])?.kind, 'quarry'); assert.equal(depositAt({ x: ore.x, z: ore.z - 3 }, [])?.kind, 'shaft');
  assert.equal(depositAt(rock, [{ x: rock.x, z: rock.z }]), null); assert.equal(depositAt({ x: rock.x + 9, z: rock.z }, [])?.kind === 'quarry', false);
});
