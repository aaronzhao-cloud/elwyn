import test from 'node:test';
import assert from 'node:assert/strict';
import { fitMetaDescription, fitMetaTitle } from '../src/utils/meta.ts';
import { LOCALES } from '../src/i18n/config.ts';
import { getMessages } from '../src/i18n/messages/index.ts';
import { TESTS } from '../src/data/tests/index.ts';
import { getLocalizedTest } from '../src/data/tests/localized.ts';

const template = ' — Elwyn';
const shortTitlePad = { ja: '（無料診断）', ko: ' 무료 테스트', el: ' (Δωρεάν)' } as Record<string, string>;
// Mirrors Metadata.astro clampDescription (the rendered meta description is clamped to 160 chars).
function renderedDescription(value: string): string {
  const t = value.trim();
  if (t.length <= 160) return t;
  const cut = t.slice(0, 157);
  const sp = cut.lastIndexOf(' ');
  return `${(sp > 100 ? cut.slice(0, sp) : cut).replace(/[,;:.\s]+$/, '')}…`;
}

test('fitMetaTitle pads short titles and trims long ones', () => {
  assert.equal(fitMetaTitle('仕組み', { pad: ' — 実際に使える結果' }) + template, '仕組み — 実際に使える結果 — Elwyn');
  assert.equal(fitMetaTitle('x'.repeat(65)).length + template.length, 65);
  assert.equal(fitMetaTitle('One', { pad: ' — extra' }) + template, 'One — extra — Elwyn');
});

test('fitMetaDescription fills only short descriptions without exceeding max', () => {
  assert.equal(fitMetaDescription('short'), 'short');
  const filled = fitMetaDescription('短い説明', { fill: '追加の説明文。' });
  assert.equal(filled, '短い説明 追加の説明文。');
  assert.ok(fitMetaDescription('a'.repeat(160), { fill: 'more text that should not be added' }).length === 160);
  assert.ok(fitMetaDescription('a'.repeat(40), { fill: 'b'.repeat(300) }).length <= 165);
});

test('all localized test and quiz meta titles/descriptions fit search-result bounds', () => {
  for (const lang of LOCALES) {
    const m = getMessages(lang);
    for (const base of TESTS) {
      const t = getLocalizedTest(base.slug, lang);
      assert.ok(t);
      for (const key of ['testTitle', 'quizTitle'] as const) {
        const raw = m.meta[key].replace('{title}', t.title);
        const title = fitMetaTitle(raw, { pad: shortTitlePad[lang] }) + template;
        assert.ok(title.length >= 20 && title.length <= 65, `${lang}/${base.slug} ${key}: ${title.length} ${title}`);
      }
      const desc = renderedDescription(t.metaDescription);
      assert.ok(desc.length >= 80 && desc.length <= 165, `${lang}/${base.slug} desc: ${desc.length}`);
    }
  }
});

test('sample report, FAQ and how-it-works localized metadata fit bounds', () => {
  for (const lang of LOCALES) {
    const m = getMessages(lang);
    const sampleTitle = m.sample.metaTitle + template;
    assert.ok(sampleTitle.length >= 20 && sampleTitle.length <= 65, `${lang} sample title ${sampleTitle.length}`);
    const sampleDesc = renderedDescription(m.sample.metaDescription);
    assert.ok(sampleDesc.length >= 80 && sampleDesc.length <= 165, `${lang} sample desc: ${sampleDesc.length}`);
    const faqTitle = fitMetaTitle(m.home.faqTitle, { pad: ` — ${m.home.whyTitle}` }) + template;
    assert.ok(faqTitle.length >= 20 && faqTitle.length <= 65, `${lang} faq title ${faqTitle.length}`);
    const faqDesc = fitMetaDescription((m.home.faq[0]?.a ?? m.home.whySubtitle).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 155), { fill: m.home.whySubtitle });
    assert.ok(faqDesc.length >= 80 && faqDesc.length <= 165, `${lang} faq desc ${faqDesc.length}`);
    const hiwTitle = fitMetaTitle(m.nav.howItWorks, { pad: ` — ${m.home.whyTitle}` }) + template;
    assert.ok(hiwTitle.length >= 20 && hiwTitle.length <= 65, `${lang} hiw title ${hiwTitle.length}`);
    const hiwDesc = fitMetaDescription(`${m.home.stepsTitle} ${m.home.stepsSubtitle}`, { fill: m.home.whySubtitle });
    assert.ok(hiwDesc.length >= 80 && hiwDesc.length <= 165, `${lang} hiw desc ${hiwDesc.length}`);
  }
});
