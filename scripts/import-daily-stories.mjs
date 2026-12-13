import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const sourceFile = new URL('../content/story-library/Super_Day_Thu_vien_64_cau_chuyen_MASTER.md', import.meta.url);
const fields = {
  'Bối cảnh': 'background',
  'Thông tin': 'background',
  'Thông tin cơ bản': 'background',
  'Cảm xúc': 'emotion',
  'Cảm xúc chủ đạo': 'emotion',
  'Hình ảnh': 'image_brief',
  'Gợi ý hình ảnh': 'image_brief',
  'Câu chuyện': 'story_markdown',
  'Dư âm': 'afterthought',
  'Một câu nói có nguồn': 'sourced_quote',
  'Dữ kiện cần giữ': 'verified_facts',
  'Dữ kiện cần giữ chính xác': 'verified_facts',
  'Nguồn': 'source_notes',
  'Nguồn kiểm chứng': 'source_notes',
};

export function parseStoryLibrary(markdown) {
  const sections = markdown.replace(/\r\n/g, '\n').split(/^# PHẦN (?:I|II|III) — /m);
  if (sections.length !== 4) throw new Error('Expected both story sections and the editorial guide');

  return sections.slice(1, 3).flatMap((section, group) => {
    const prefix = group === 0 ? 'DL' : 'DN';
    const category = group === 0 ? 'landmark' : 'person';
    const entries = [...section.matchAll(/^## ((?:DL|DN)-\d{2}) · (.+)\n([\s\S]*?)(?=^## (?:DL|DN)-\d{2} · |(?![\s\S]))/gm)];
    if (entries.length !== 32) throw new Error(`Expected 32 ${category} stories, found ${entries.length}`);

    return entries.map(([block, id, title, body], index) => {
      const expected = `${prefix}-${String(index + 1).padStart(2, '0')}`;
      if (id !== expected) throw new Error(`Expected ${expected}, found ${id}`);

      const subtitle = body.match(/^### (.+)$/m)?.[1] ?? null;
      const labels = [...body.matchAll(/^\*\*([^*\n]+?)\*\*[ \t]*:?/gm)];
      const extracted = {};
      for (const [i, label] of labels.entries()) {
        const name = label[1].replace(/:$/, '');
        const field = fields[name];
        if (!field || field in extracted) throw new Error(`${id}: unexpected field ${name}`);
        extracted[field] = body.slice(label.index + label[0].length, labels[i + 1]?.index)
          .replace(/\n\n---\s*$/, '').replace(/^\\\n/, '').trim().replace(/\\$/, '').trim();
      }

      // The first batch starts the story after the image brief without a heading.
      if (!('story_markdown' in extracted) && extracted.image_brief) {
        const boundary = extracted.image_brief.indexOf('\n\n');
        if (boundary !== -1) {
          extracted.story_markdown = extracted.image_brief.slice(boundary).trim();
          extracted.image_brief = extracted.image_brief.slice(0, boundary);
        }
      }

      const sources = [...new Set(extracted.source_notes?.match(/https?:\/\/[^\s\\<>]+/g) ?? [])];
      if (!extracted.story_markdown || sources.length === 0) throw new Error(`${id}: missing story or source URLs`);
      for (const source of sources) new URL(source);

      const locationOrLifespan = group === 0 ? title.match(/,\s*(.+)$/)?.[1] : title.match(/\(([^()]+)\)$/)?.[1];
      return {
        id, title, category, subtitle,
        location_or_lifespan: locationOrLifespan ?? null,
        emotion: extracted.emotion ?? null,
        image_brief: extracted.image_brief ?? null,
        story_markdown: extracted.story_markdown,
        afterthought: extracted.afterthought ?? null,
        verified_facts: extracted.verified_facts ?? null,
        sources,
        source_markdown: block.replace(/\n\n---\s*$/, ''),
        display_order: group * 32 + index + 1,
      };
    });
  });
}

export function storyImportSql(stories) {
  const columns = Object.keys(stories[0]);
  const payload = JSON.stringify(stories);
  if (payload.includes('$daily_story_import$')) throw new Error('Unexpected SQL delimiter in the source');
  const projection = columns.join(', ');
  const updates = columns.filter(column => column !== 'id').map(column => `${column} = excluded.${column}`);
  const originalFields = columns.map(column => `daily_stories.${column}`).join(', ');
  const importedFields = columns.map(column => `excluded.${column}`).join(', ');
  return `insert into super_day.daily_stories (${projection})
select ${projection}
from jsonb_populate_recordset(null::super_day.daily_stories, $daily_story_import$${payload}$daily_story_import$::jsonb)
on conflict (id) do update set
  ${updates.join(',\n  ')},
  content_verified_at = null,
  visible_from = null
where daily_stories.publication_status = 'draft'
  and (${originalFields}) is distinct from (${importedFields});\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const markdown = await readFile(process.argv[2] ?? sourceFile, 'utf8');
  process.stdout.write(storyImportSql(parseStoryLibrary(markdown)));
}
