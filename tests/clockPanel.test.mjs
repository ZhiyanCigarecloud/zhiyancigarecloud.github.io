import assert from 'node:assert/strict';
import {test} from 'node:test';
import {clockPanelPlacement} from '../src/utils/clockPanel.ts';

const ball = 54, gap = 10;

test('球贴在左右下角时，面板随球对齐并位于上方', () => {
  for (const x of [0, 1360 - ball]) {
    const y = 860 - ball;
    const p = clockPanelPlacement(1360, 860, x, y, ball, ball);
    assert.equal(p.x, x === 0 ? 0 : 1360 - p.width);
    assert.equal(p.y + p.height + gap, y);
  }
});

test('球贴近顶部时，面板自动翻到下方', () => {
  const p = clockPanelPlacement(360, 800, 0, 0, ball, ball);
  assert.equal(p.x, 0);
  assert.equal(p.y, ball + gap);
});

test('垂直空间不足且旁边有足够空间时，面板放在球旁边', () => {
  const p = clockPanelPlacement(1360, 800, 1360 - ball, 373, ball, ball);
  assert.equal(p.x + p.width + gap, 1360 - ball);
  assert.equal(p.y + p.height / 2, 373 + ball / 2);
});

test('拖动时面板坐标实时变化，保持在安全区域内', () => {
  for (const [w, h] of [[1360, 860], [362, 808], [292, 532], [816, 354], [200, 100]]) {
    for (let x = 0; x <= w - ball; x += 17) {
      for (let y = 0; y <= h - ball; y += 17) {
        const p = clockPanelPlacement(w, h, x, y, ball, ball);
        assert.ok(p.x >= 0 && p.y >= 0);
        assert.ok(p.x + p.width <= w && p.y + p.height <= h);
        assert.ok(p.width > 0 && p.height > 0);
      }
    }
  }
  const a = clockPanelPlacement(1360, 860, 200, 720, ball, ball);
  const b = clockPanelPlacement(1360, 860, 300, 740, ball, ball);
  assert.equal(b.x - a.x, 100);
  assert.equal(b.y - a.y, 20);
});

test('窄屏中部空间不足时缩短面板，避免悬浮球遮住面板内的控件', () => {
  const p = clockPanelPlacement(292, 532, 0, 239, ball, ball);
  assert.equal(p.width, 292);
  assert.ok(p.height >= 160 && p.height < 292);
  assert.ok(p.y + p.height + gap <= 239 || p.y >= 239 + ball + gap);
});
