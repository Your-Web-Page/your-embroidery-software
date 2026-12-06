import * as migration_20261204_220641_initial from './20261204_220641_initial'

export const migrations = [
  {
    up: migration_20261204_220641_initial.up,
    down: migration_20261204_220641_initial.down,
    name: '20261204_220641_initial',
  },
]
