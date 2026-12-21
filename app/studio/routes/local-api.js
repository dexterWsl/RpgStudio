'use strict';
// 工程自己的本地接口转发：只负责按约定加载 <gameRoot>/js/rpgstudio/local-api.cjs 并传入数据。
// 接口名、参数、读写内容都属于工程自己，通用引擎不认识任何具体业务。
const fs = require('node:fs');
const path = require('node:path');
const { UserError } = require('../lib/util.js');

module.exports = function (ctx) {
  ctx.localApi = async function (action, reqData) {
    if (!/^[a-zA-Z0-9_-]+$/.test(action)) throw new UserError('本地接口名不对');
    const file = path.join(ctx.project.gameRoot(), 'js', 'rpgstudio', 'local-api.cjs');
    if (!fs.existsSync(file)) throw new UserError('这个工程没有提供本地接口');
    let api;
    try {
      delete require.cache[require.resolve(file)];
      api = require(file);
    } catch (error) { throw new Error('加载工程本地接口失败：' + error.message); }
    if (typeof api !== 'function') throw new UserError('工程本地接口格式不对');
    const out = await api(action, { ...reqData, gameRoot: ctx.project.gameRoot() });
    if (out && typeof out === 'object' && 'body' in out) return { status: Number(out.status) || 200, body: out.body };
    return { status: 200, body: out };
  };
  return {};
};
