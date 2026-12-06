import * as migration_20261204_220644_initial from './20261204_220644_initial'

export const migrations = [
  {
    up: migration_20261204_220644_initial.up,
    down: migration_20261204_220644_initial.down,
    name: '20261204_220644_initial',
  },
]
