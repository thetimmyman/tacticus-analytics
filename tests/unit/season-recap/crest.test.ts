import { expect, it } from 'vitest'
import { clearBlackMargin } from '@/app/components/season-recap/crest'

function sample() {
  const data = new Uint8ClampedArray(20 * 20 * 4)
  const index = (x: number, y: number) => (x + y * 20) * 4
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      const mark = x >= 5 && x <= 14 && y >= 3 && y <= 16
      const dark = x >= 7 && x <= 12 && y >= 6 && y <= 10
      data.set(mark && !dark ? [232, 176, 4, 255] : [2, 1, 0, 255], index(x, y))
    }
  }
  return { data, index, width: 20, height: 20 }
}

it('clears a black border without erasing black details inside the crest', () => {
  const bitmap = sample()
  const { data, index } = bitmap
  const bounds = clearBlackMargin(bitmap)
  expect(bounds).toBeDefined()
  expect(bounds!.width).toBeLessThan(20)
  expect(bounds!.height).toBeGreaterThanOrEqual(14)
  expect(data[index(0, 0) + 3]).toBe(0)
  expect(data[index(4, 7) + 3]).toBe(0)
  expect(data.slice(index(6, 7), index(6, 7) + 4)).toEqual(
    new Uint8ClampedArray([232, 176, 4, 255])
  )
  expect(data[index(9, 8) + 3]).toBe(255)
})

it('softens the outer edge without following black lines into the mark', () => {
  const bitmap = sample()
  const { data, index } = bitmap
  data.set([38, 38, 38, 255], index(4, 9))
  for (let x = 5; x < 8; x++) data.set([0, 0, 0, 255], index(x, 6))
  clearBlackMargin(bitmap)
  expect(data[index(4, 9) + 3]).toBe(128)
  expect(data[index(8, 7) + 3]).toBe(255)
})

it('preserves existing transparency, colored borders and solid black marks', () => {
  for (const kind of ['transparent', 'color', 'solid']) {
    const bitmap = sample()
    const { data, index } = bitmap
    if (kind === 'transparent') data[index(0, 0) + 3] = 0
    if (kind === 'color') {
      for (let x = 0; x < 20; x++) data[index(x, 0) + 2] = 180
    }
    if (kind === 'solid') {
      for (let i = 0; i < data.length; i += 4) data.set([0, 0, 0, 255], i)
    }
    const before = data.slice()
    expect(clearBlackMargin(bitmap)).toBeUndefined()
    expect(data).toEqual(before)
  }
})
