'use strict';
const path = require('path');
const { installRuntimePlugin } = require('./runtime-plugin.js');

const PLUGIN = 'RpgStudio_MapEffects';
const PLUGIN_FILE = `js/plugins/${PLUGIN}.js`;
const SOURCE = path.join(__dirname, '../web/map-effects.js');
const ENTRY = { name: PLUGIN, status: true, description: 'rpgStudio 地图通行、高低差、天气和照明', parameters: {} };

function ensure(root, backupsDir) {
  installRuntimePlugin(root, backupsDir || path.join(root, 'backups', 'studio'), { entry: ENTRY, source: SOURCE, backupPrefix: 'map-effects' });
}

module.exports = { ...require('../web/map-effects.js'), PLUGIN, ENTRY, PLUGIN_FILE, SOURCE, ensure };
