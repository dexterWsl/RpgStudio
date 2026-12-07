'use strict';
const { blankPage, END } = require('../lib/util.js');

const KEY = 'rpgStudioOpening';
const TAG = '<RpgStudioOpening>';
const PAGE = 'RpgStudioOpeningPage ';
const TAIL = 'RpgStudioOpeningHandoff';
const cmd = (code, ...parameters) => ({ code, indent: 0, parameters });
const gameStart = s => ({ map: Number(s.startMapId), x: Number(s.startX), y: Number(s.startY), dir: 2 });
function setStart(s, point) {
  s.startMapId = point.map;
  s.startX = point.x;
  s.startY = point.y;
}
const ownedEvent = (map, id) => map?.events?.[id]?.note === TAG ? map.events[id] : null;

function pagesOf(event) {
  const pages = [];
  for (const c of event?.pages?.[0]?.list || []) {
    const line = c.code === 108 && !c.indent ? String(c.parameters[0]) : '';
    if (line === TAIL) break;
    if (line?.startsWith(PAGE)) {
      const { id, title } = JSON.parse(line.slice(PAGE.length));
      pages.push({ id, title, list: [] });
    } else if (pages.length) pages.at(-1).list.push(c);
  }
  for (const page of pages) page.list.push(END());
  return pages;
}

function eventFor(id, stage, handoff, pages, script) {
  const active = blankPage(), done = blankPage();
  active.priorityType = done.priorityType = 0;
  active.through = done.through = true;
  active.trigger = 3;
  active.list = [cmd(123, 'A', 0), ...script.stageCommands('openingGuard', {}), cmd(134, 0)];
  for (const { id, title, list } of pages) {
    active.list.push(cmd(108, PAGE + JSON.stringify({ id, title })), ...list.slice(0, -1));
  }
  active.list.push(cmd(108, TAIL), cmd(201, 0, handoff.map, handoff.x, handoff.y, handoff.dir, 0), cmd(134, 1), END());
  done.conditions.selfSwitchValid = true;
  return { id, name: '游戏开场', note: TAG, x: stage.x, y: stage.y, pages: [active, done] };
}

module.exports = { KEY, gameStart, setStart, ownedEvent, pagesOf, eventFor };
