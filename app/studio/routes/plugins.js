'use strict';
const { need } = require('../lib/util.js');
const Catalog = require('../core/plugin-catalog.js');
const Market = require('../core/plugin-market.js');
const Portrait = require('../core/animated-portrait.js');
const Layered = require('../core/layered-portrait.js');
const CustomMenu = require('../core/custom-menu.js');
const { screenOf } = require('../core/portrait-region.js');

module.exports = function (ctx) {
  const { project, where, opts } = ctx;
  const menuView = () => {
    const system = project.sys(), supported = project.engine().name === 'MZ';
    return { profile: CustomMenu.profileOf(system), revision: CustomMenu.revision(system), supported, canWrite: supported && !opts.readOnly,
      native: CustomMenu.NATIVE, operators: CustomMenu.OPERATORS, variables: project.rows('var'), switches: project.rows('switch') };
  };
  return {
    get: {
      plugins(T) { return { engine: project.engine().name, rows: Catalog.catalog(project, T.xref.each), market: Market.cards(project) }; },
      'plugin/details'(T, q) {
        const plugin = Catalog.details(project, T.xref.each, q('id'));
        need(plugin, '找不到这个插件');
        for (const command of plugin.commands) command.refs = command.refs.map(ref => ({ ...ref, where: where(ref.at) }));
        return { plugin };
      },
      'plugin/animated-portrait'() {
        const system = project.sys();
        return { profile: Portrait.profileOf(system), clips: Portrait.clipsOf(project), models: Portrait.modelsOf(project), layered: Layered.choices(project),
          screen: screenOf(system),
          states: Portrait.STATES, canWrite: !opts.readOnly };
      },
      'plugin/custom-menu': menuView,
    },
    post: {
      'plugin/custom-menu'(T, body) {
        need(project.engine().name === 'MZ', '自定义界面需要 RPG Maker MZ');
        const current = project.sys();
        need(body?.revision === CustomMenu.revision(current), '界面已在别处更新，请刷新后再保存');
        const profile = CustomMenu.parseProfile(body, project, T);
        T.store.edit(['System.json'], docs => {
          if (profile.enabled || CustomMenu.used(current)) CustomMenu.setEnabled(ctx, profile.enabled);
          docs['System.json'][CustomMenu.KEY] = profile;
        });
        return { profile, revision: CustomMenu.revision({ [CustomMenu.KEY]: profile }) };
      },
      'plugin/custom-menu/check'(T, body) {
        need(project.engine().name === 'MZ', '自定义界面需要 RPG Maker MZ');
        return { mode: CustomMenu.compileAction(T, body?.text).mode };
      },
      'plugin/animated-portrait'(T, b) {
        const profile = Portrait.parseProfile(b, project);
        T.store.edit(['System.json'], docs => {
          const system = docs['System.json'];
          if (profile.enabled && profile.mode === 'layered') Layered.ensure(ctx);
          if (profile.enabled || Portrait.used(system)) Portrait.setEnabled(ctx, profile.enabled);
          system[Portrait.KEY] = profile;
        });
        return { profile };
      },
    },
  };
};
