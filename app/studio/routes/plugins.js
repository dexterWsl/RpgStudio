'use strict';
const { need } = require('../lib/util.js');
const Catalog = require('../core/plugin-catalog.js');
const Market = require('../core/plugin-market.js');
const Portrait = require('../core/animated-portrait.js');
const Layered = require('../core/layered-portrait.js');
const CustomMenu = require('../core/custom-menu.js');
const CardDuel = require('../core/card-duel.js');
const MiniBlackjack = require('../core/minigame-blackjack.js');
const MiniDuel = require('../core/minigame-duel.js');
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
      plugins(T) { return { engine: project.engine().name, rows: Catalog.catalog(project, T.xref.each),
        market: Market.cards(project, !!ctx.workDataDir()), canRepair: !opts.readOnly && !ctx.workDataDir() }; },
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
      'plugin/card-duel'(T) {
        const system = project.sys(), profile = CardDuel.profileOf(system);
        const card = Market.cards(project).find(c => c.id === CardDuel.ENTRY.name);
        return { key: CardDuel.KEY, plugin: CardDuel.ENTRY.name, enabled: profile.enabled, active: !!card?.enabled, issue: card?.issue || '',
          duels: profile.duels, images: project.listImages('pictures'), screen: screenOf(system),
          variables: project.rows('var').map(r => ({ id: r.id, name: r.name || '' })),
          template: CardDuel.rules.brandNewDuel(), canWrite: !opts.readOnly };
      },
      'plugin/minigame-blackjack'() {
        const system = project.sys(), profile = MiniBlackjack.profileOf(system);
        const cards = Market.cards(project);
        const card = cards.find(c => c.id === MiniBlackjack.ENTRY.name);
        const host = cards.find(c => c.id === MiniBlackjack.HOST_ENTRY.name);
        return { key: MiniBlackjack.KEY, plugin: MiniBlackjack.ENTRY.name, host: MiniBlackjack.HOST_PLUGIN, hostActive: !!host?.enabled,
          enabled: profile.enabled, active: !!(card?.enabled && host?.enabled), issue: card?.issue || host?.issue || '',
          ...MiniBlackjack.Library.eventDraft(profile.schemes, profile.library), images: project.listImages('pictures'), screen: screenOf(system),
          variables: project.rows('var').map(r => ({ id: r.id, name: r.name || '' })),
          switches: project.rows('switch').map(r => ({ id: r.id, name: r.name || '' })),
          template: MiniBlackjack.Library.template(), descriptors: MiniBlackjack.descriptors(), canWrite: !opts.readOnly };
      },
      'plugin/minigame-duel'() {
        const system = project.sys(), profile = MiniDuel.profileOf(system);
        const cards = Market.cards(project);
        const card = cards.find(c => c.id === MiniDuel.ENTRY.name);
        const host = cards.find(c => c.id === MiniDuel.HOST_ENTRY.name);
        return { key: MiniDuel.KEY, plugin: MiniDuel.ENTRY.name, host: MiniDuel.HOST_PLUGIN, hostActive: !!host?.enabled,
          enabled: profile.enabled, active: !!(card?.enabled && host?.enabled), issue: card?.issue || host?.issue || '',
          schemes: profile.schemes, images: project.listImages('pictures'), screen: screenOf(system),
          variables: project.rows('var').map(r => ({ id: r.id, name: r.name || '' })),
          switches: project.rows('switch').map(r => ({ id: r.id, name: r.name || '' })),
          template: MiniDuel.rules.brandNewDuel(), descriptors: MiniDuel.descriptors(), canWrite: !opts.readOnly };
      },
    },
    post: {
      'plugin/repair'(T, body) {
        Market.repair(ctx, body.id);
        return {};
      },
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
      'plugin/card-duel'(T, b) {
        need(!opts.readOnly, '只读模式不能保存牌局配置');
        const enabled = b?.enabled === true;
        const duels = CardDuel.sanitizeDuels(b?.duels, project.sys(), project);
        need(!enabled || duels.length > 0, '启用牌局·弱点前，请至少保存一场牌局');
        T.store.edit(['System.json'], docs => { docs['System.json'][CardDuel.KEY] = { enabled, duels }; });
        CardDuel.setEnabled(ctx, enabled);
        return { enabled, duels };
      },
      'plugin/minigame-blackjack'(T, b) {
        need(!opts.readOnly, '只读模式不能保存小游戏配置');
        const profile = MiniBlackjack.prepare(T, b, project);
        T.store.edit(['System.json'], docs => { docs['System.json'][MiniBlackjack.KEY] = profile; });
        MiniBlackjack.setEnabled(ctx, profile.enabled);
        return profile;
      },
      'plugin/minigame-duel'(T, b) {
        need(!opts.readOnly, '只读模式不能保存打牌方案');
        const enabled = b?.enabled === true;
        const schemes = MiniDuel.sanitizeSchemes(b?.schemes, project.sys(), project);
        need(!enabled || schemes.length > 0, '启用小游戏·打牌前，请至少保存一套方案');
        T.store.edit(['System.json'], docs => { docs['System.json'][MiniDuel.KEY] = { enabled, schemes }; });
        MiniDuel.setEnabled(ctx, enabled);
        return { enabled, schemes };
      },
    },
  };
};
