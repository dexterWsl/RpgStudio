/*:
 * @target MZ
 * @plugindesc rpgStudio 多帧行走图
 * @help 为标记在 System.json.rpgStudioSpriteFrames 中的行走图启用任意 N 帧走路动画。
 * 未登记的行走图保持 RPG Maker 原生 3 帧行为。
 */
(function () {
  'use strict';

  function specOf(name) {
    if (!name || !$dataSystem || !$dataSystem.rpgStudioSpriteFrames) return null;
    var map = $dataSystem.rpgStudioSpriteFrames;
    if (!Object.prototype.hasOwnProperty.call(map, name)) return null;
    var cfg = map[name];
    if (!cfg || !(cfg.frames >= 2)) return null;
    return cfg;
  }

  function frameOfPattern(cfg, pattern) {
    var n = cfg.frames;
    if (cfg.loop === 'pingpong') {
      var span = Math.max(1, (n - 1) * 2);
      var p = ((pattern % span) + span) % span;
      return p < n ? p : span - p;
    }
    return ((pattern % n) + n) % n;
  }

  var _originalPattern = Game_CharacterBase.prototype.originalPattern;
  Game_CharacterBase.prototype.originalPattern = function () {
    var cfg = specOf(this._characterName);
    if (cfg) return cfg.idle != null ? cfg.idle : 0;
    return _originalPattern.call(this);
  };

  var _maxPattern = Game_CharacterBase.prototype.maxPattern;
  Game_CharacterBase.prototype.maxPattern = function () {
    var cfg = specOf(this._characterName);
    if (!cfg) return _maxPattern.call(this);
    return cfg.loop === 'pingpong' ? Math.max(1, (cfg.frames - 1) * 2) : cfg.frames;
  };

  var _pattern = Game_CharacterBase.prototype.pattern;
  Game_CharacterBase.prototype.pattern = function () {
    var cfg = specOf(this._characterName);
    if (!cfg) return _pattern.call(this);
    var max = this.maxPattern();
    return this._pattern < max ? this._pattern : this.originalPattern();
  };

  var _animationWait = Game_CharacterBase.prototype.animationWait;
  Game_CharacterBase.prototype.animationWait = function () {
    var base = _animationWait.call(this);
    var cfg = specOf(this._characterName);
    if (!cfg) return base;
    var speed = Number(cfg.speed) > 0 ? Number(cfg.speed) : 1;
    return Math.max(2, Math.round(base * (3 / cfg.frames) / speed));
  };

  var _setImage = Game_CharacterBase.prototype.setImage;
  Game_CharacterBase.prototype.setImage = function (characterName, characterIndex) {
    var prev = this._characterName;
    _setImage.call(this, characterName, characterIndex);
    if (prev !== characterName && (specOf(prev) || specOf(characterName))) {
      this.resetPattern();
    }
  };

  var _straighten = Game_CharacterBase.prototype.straighten;
  Game_CharacterBase.prototype.straighten = function () {
    _straighten.call(this);
    var cfg = specOf(this._characterName);
    if (cfg && (this.hasWalkAnime() || this.hasStepAnime())) {
      this._pattern = this.originalPattern();
    }
  };

  var _patternWidth = Sprite_Character.prototype.patternWidth;
  Sprite_Character.prototype.patternWidth = function () {
    if (this._tileId === 0 && !this._rsDiagonalFrame && this.bitmap) {
      var cfg = specOf(this._characterName);
      if (cfg) {
        return this.bitmap.width / (this._isBigCharacter ? cfg.frames : cfg.frames * 4);
      }
    }
    return _patternWidth.call(this);
  };

  var _characterBlockX = Sprite_Character.prototype.characterBlockX;
  Sprite_Character.prototype.characterBlockX = function () {
    if (!this._isBigCharacter && !this._rsDiagonalFrame) {
      var cfg = specOf(this._characterName);
      if (cfg) {
        var index = this._character.characterIndex();
        return (index % 4) * cfg.frames;
      }
    }
    return _characterBlockX.call(this);
  };

  var _characterPatternX = Sprite_Character.prototype.characterPatternX;
  Sprite_Character.prototype.characterPatternX = function () {
    if (!this._rsDiagonalFrame) {
      var cfg = specOf(this._characterName);
      if (cfg) return frameOfPattern(cfg, this._character.pattern());
    }
    return _characterPatternX.call(this);
  };
})();
