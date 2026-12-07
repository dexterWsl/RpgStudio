'use strict';

const CHOICE_HEAD = /^(?:[#＃]|■)\s*选项(?=$|[\s:：\(（])/;
const CHOICE_BRANCH = /^(?:[#＃]|■)\s*选了「([^\n]*)」$/;
const CHOICE_CANCEL = /^(?:[#＃]|■)\s*按取消时$/;
const CHOICE_END = /^(?:[#＃]|■)\s*选项结束$/;
const stripBar = line => line.replace(/^(?:│ ?)+/, '');
const CHOICE_MARK = line => CHOICE_BRANCH.test(line) || CHOICE_CANCEL.test(line) || CHOICE_END.test(line);

function structuredChoice(lines, index) {
  const head = stripBar(lines[index]).trim();
  if (!CHOICE_HEAD.test(head)) return false;
  for (let i = index + 1; i < lines.length; i++) {
    const next = stripBar(lines[i]).trim();
    if (next) return CHOICE_MARK(next);
  }
  return false;
}

module.exports = { CHOICE_HEAD, CHOICE_BRANCH, CHOICE_CANCEL, CHOICE_END, CHOICE_MARK, stripBar, structuredChoice };
