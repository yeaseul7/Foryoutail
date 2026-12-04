import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeAnalytics, trackEvent } from '../lib/analytics.ts';

test('운영 도메인에서 태그 로딩 전에 첫 조회를 설정 뒤에 보관한다', () => {
  process.env.NODE_ENV = 'production';
  globalThis.window = { location: { hostname: 'matchichi.com' } };
  const scripts = [];
  globalThis.document = {
    createElement: () => ({}),
    getElementById: (id) => scripts.find((script) => script.id === id),
    head: { appendChild: (script) => scripts.push(script) },
  };

  initializeAnalytics();
  trackEvent('view_animal_list', { result_count: 3, animal_type: undefined });
  initializeAnalytics();

  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].async, true);
  const [start, config, view] = window.dataLayer;
  assert.equal(window.dataLayer.length, 3);
  assert.equal(start[0], 'js');
  assert.deepEqual(Array.from(config), ['config', new URL(scripts[0].src).searchParams.get('id')]);
  assert.equal(Object.prototype.toString.call(view), '[object Arguments]');
  assert.deepEqual(Array.from(view), ['event', 'view_animal_list', { result_count: 3 }]);
});

test('개발 및 미리보기에서는 다른 Google 태그가 있어도 GA4 이벤트를 보내지 않는다', (t) => {
  for (const [mode, hostname] of [
    ['development', 'matchichi.com'],
    ['production', 'localhost'],
    ['production', 'preview.workers.dev'],
  ]) {
    process.env.NODE_ENV = mode;
    const gtag = t.mock.fn();
    globalThis.window = { location: { hostname }, gtag };
    initializeAnalytics();
    trackEvent('click_adoption_phone', { source_page: 'shelter_detail' });
    assert.equal(gtag.mock.callCount(), 0);
    assert.equal(window.dataLayer, undefined);
  }
});
