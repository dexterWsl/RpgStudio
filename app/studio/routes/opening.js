'use strict';
const { createHash } = require('node:crypto');
const { END, need, int, UserError } = require('../lib/util.js');
const { KEY, gameStart, setStart, ownedEvent, pagesOf, eventFor } = require('../core/opening.js');

module.exports = function ({ project }) {
  const readMap = id => id && project.has('map', id) ? project.map(id) : null;
  function current() {
    const system = project.sys(), stage = gameStart(system), config = system[KEY];
    const event = config ? ownedEvent(readMap(config.map), config.id) : null;
    const handoff = config?.handoff || stage;
    const revision = createHash('sha256').update(JSON.stringify([stage, config, event])).digest('hex');
    return { stage, handoff, config, event, revision };
  }

  function view(T) {
    const { stage, handoff, event, config, revision } = current();
    const existing = (readMap(stage.map)?.events || []).flatMap(e => {
      if (!e || e === event) return [];
      const first = (e.pages || []).findLastIndex(p => p && !Object.entries(p.conditions || {}).some(([key, value]) => key.endsWith('Valid') && value));
      const page = e.pages?.[first];
      return page?.trigger === 3 && page.list?.some(c => c.code !== 0)
        ? [{ map: stage.map, id: e.id, name: e.name, page: first }] : [];
    });
    return {
      enabled: !!event, stage, handoff, revision, existing,
      hero: project.rows('actor').find(a => a.id === project.sys().partyMembers?.[0])?.name || '',
      missing: !!config && !event,
      maps: project.mapList().map(({ id, name }) => ({ id, name })),
      pages: pagesOf(event).map(({ id, title, list }) => ({ id, title, text: T.merger.analyzeList(list).text })),
    };
  }

  function point(data, label) {
    need(data && data.map && data.x != null && data.y != null, '请在地图上选择' + label);
    const map = int(data.map), x = int(data.x), y = int(data.y), m = readMap(map);
    need(m && x >= 0 && y >= 0 && x < m.width && y < m.height, label + '不在地图范围内');
    return { map, x, y, dir: [2, 4, 6, 8].includes(data.dir) ? data.dir : 2 };
  }

  function compile(T, pages, oldEvent, mapId) {
    need(Array.isArray(pages) && pages.length >= 1 && pages.length <= 20, '开场需要 1～20 页');
    const old = new Map(pagesOf(oldEvent).map(page => [page.id, page.list]));
    const ids = new Set();
    return pages.map((p, index) => {
      const id = int(p?.id), title = String(p?.title || '').trim() || '第 ' + (index + 1) + ' 页';
      need(id > 0 && !ids.has(id), '开场页编号不能重复');
      ids.add(id);
      const base = old.get(id) || [END()];
      try {
        const { list } = T.merger.mergeList(base, String(p.text || ''), { mapId, autoClear: false });
        return { id, title: title.slice(0, 80), list };
      } catch (e) {
        throw new UserError('第 ' + (index + 1) + ' 页「' + title + '」' + e.message);
      }
    });
  }

  return {
    get: { opening: T => view(T) },
    post: {
      'opening/save'(T, body) {
        const old = current();
        need(body.revision === old.revision, '开场已在别处更新，请刷新后再保存');
        const enabled = body.enabled === true;
        const stage = enabled ? point(body.stage, '开场位置') : null;
        const handoff = enabled ? point(body.handoff, '接管位置') : old.handoff;
        if (!enabled && !old.config) return { view: view(T) };
        const pages = enabled ? compile(T, body.pages, old.event, stage.map) : [];
        const former = old.event ? project.mapFile(old.config.map) : '';
        const next = stage ? project.mapFile(stage.map) : '';
        T.store.edit(['System.json', ...new Set([former, next].filter(Boolean))], docs => {
          const s = docs['System.json'];
          if (former && former !== next) docs[former].events[old.config.id] = null;
          if (!enabled) {
            delete s[KEY];
            if (readMap(handoff.map)) setStart(s, handoff);
            return;
          }
          const events = docs[next].events || (docs[next].events = [null]);
          const empty = events.findIndex((e, i) => i > 0 && !e);
          const id = former === next ? old.config.id : empty > 0 ? empty : Math.max(1, events.length);
          events[id] = eventFor(id, stage, handoff, pages, T.script);
          setStart(s, stage);
          s[KEY] = { map: stage.map, id, handoff };
        });
        return { view: view(T) };
      },
    },
  };
};
