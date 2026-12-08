#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generates clean, expressive RPG Maker MZ pixel & battler art assets in /tmp/hero_village_art
to be imported 100% via rpgStudio's own APIs (doll/save, upload/assets + assets/commit, upload/layered-portrait):
  1. Hero Aaron (勇者亚伦): 3x4 walk (144x192), 3x4 attack (144x192), and 9x6 SV Battler (576x384, 64x64 cells)
     with distinct sword slash frames AND unmistakable recoil + impact-spark DAMAGE (受击动作) frames!
  2. Companion Eileen (游侠艾琳): 3x4 walk, 3x4 attack, and 9x6 SV Battler (emerald cloak + bow + recoil damage)!
  3. Enemy Battler Portraits (敌人立绘):
     - 翠林史莱姆.png (220x200 glossy emerald crystal slime battler)
     - 荒原哥布林头目.png (280x280 armored goblin war-chief with spiked club & crimson cape)
  4. Map Object / Monster Sprites:
     - !$传家宝箱.png (144x192 3x4 chest: closed -> half-open -> glowing -> open)
     - $翠林史莱姆.png (144x192 3x4 roaming slime map sprite)
     - $哥布林头目.png (144x192 3x4 boss goblin map sprite)
  5. Dialogue Busts (立绘/):
     - 勇者_坚定.png, 艾琳_微笑.png, 村长_慈祥.png
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = "/tmp/hero_village_art"
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(OUT, "busts"), exist_ok=True)


def draw_chibi_char(dr: ImageDraw.Draw, ox: int, oy: int, palette: dict, dir_row: int = 0, step: int = 0, attack: bool = False):
    """Draws a crisp 48x48 chibi RPG character centered inside (ox..ox+48, oy..oy+48)."""
    hair = palette["hair"]
    cloth = palette["cloth"]
    trim = palette["trim"]
    skin = (250, 214, 182, 255)
    outline = (28, 24, 34, 255)
    bob = -1 if step == 1 else 0
    leg_l = (-2 if step == 0 else (2 if step == 2 else 0))
    leg_r = -leg_l

    # Ground shadow
    dr.ellipse((ox + 13, oy + 40, ox + 35, oy + 46), fill=(0, 0, 0, 95))
    # Boots / legs
    dr.rounded_rectangle((ox + 16, oy + 34 + leg_l, ox + 22, oy + 43 + leg_l), radius=2, fill=(72, 48, 36, 255), outline=outline)
    dr.rounded_rectangle((ox + 26, oy + 34 + leg_r, ox + 32, oy + 43 + leg_r), radius=2, fill=(72, 48, 36, 255), outline=outline)
    # Cape (back/side)
    if palette.get("cape"):
        dr.polygon([(ox + 12, oy + 21 + bob), (ox + 36, oy + 21 + bob), (ox + 39, oy + 38 + bob), (ox + 9, oy + 38 + bob)],
                   fill=palette["cape"], outline=outline)
    # Tunic / armor torso
    dr.rounded_rectangle((ox + 14, oy + 21 + bob, ox + 34, oy + 36 + bob), radius=4, fill=cloth, outline=outline)
    dr.rectangle((ox + 22, oy + 22 + bob, ox + 26, oy + 35 + bob), fill=trim)
    dr.rectangle((ox + 15, oy + 29 + bob, ox + 33, oy + 31 + bob), fill=(92, 66, 40, 255))

    # Head & hair
    dr.ellipse((ox + 13, oy + 6 + bob, ox + 35, oy + 25 + bob), fill=skin, outline=outline)
    if dir_row == 3:  # Up (back of head)
        dr.ellipse((ox + 12, oy + 5 + bob, ox + 36, oy + 24 + bob), fill=hair, outline=outline)
    else:
        dr.pieslice((ox + 12, oy + 4 + bob, ox + 36, oy + 22 + bob), 165, 15, fill=hair, outline=outline)
        ex_shift = -3 if dir_row == 1 else (3 if dir_row == 2 else 0)
        dr.rectangle((ox + 18 + ex_shift, oy + 14 + bob, ox + 20 + ex_shift, oy + 17 + bob), fill=(25, 32, 48, 255))
        dr.rectangle((ox + 28 + ex_shift, oy + 14 + bob, ox + 30 + ex_shift, oy + 17 + bob), fill=(25, 32, 48, 255))
        # Headband / circlet
        dr.rectangle((ox + 14, oy + 10 + bob, ox + 34, oy + 12 + bob), fill=trim)

    # Weapon swing on attack sheet
    if attack:
        if palette.get("bow"):
            dr.arc((ox + 4, oy + 12, ox + 22, oy + 36), 110, 250, fill=(180, 120, 56, 255), width=3)
            dr.line((ox + 6, oy + 24, ox + 24, oy + 24), fill=(240, 248, 255, 255), width=2)
        else:
            ang = [-35, 10, 55][step]
            rad = math.radians(ang)
            x1 = ox + 24 + int(18 * math.cos(rad))
            y1 = oy + 26 + int(18 * math.sin(rad))
            dr.line((ox + 22, oy + 26, x1, y1), fill=(226, 238, 255, 255), width=4)
            dr.arc((ox + 6, oy + 8, ox + 42, oy + 42), ang - 45, ang + 10, fill=(125, 211, 252, 190), width=3)


def make_walk_and_attack_sheets(prefix: str, palette: dict):
    for is_atk, suf in [(False, ""), (True, "_攻击")]:
        # Note: doll/save expects identical single-cell size across walk (3x4), attack (3x4), and battle (9x6)!
        # So we use 64x64 per cell -> walk/attack = 192x256, battle = 576x384!
        im = Image.new("RGBA", (64 * 3, 64 * 4), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im, "RGBA")
        for r in range(4):
            for c in range(3):
                draw_chibi_char(dr, c * 64 + 8, r * 64 + 12, palette, dir_row=r, step=c, attack=is_atk)
        im.save(os.path.join(OUT, f"{prefix}{suf}.png"))


def make_sv_battler_9x6(out_name: str, palette: dict):
    """
    RPG Maker MZ 9x6 Side-View Battler Sheet (576x384, 18 motions x 3 frames, 64x64 per frame, facing LEFT):
      ColGroup 0 (x=0..191), rows 0..5:
        0: walk, 1: wait, 2: chant, 3: guard, 4: DAMAGE (受击动作!), 5: evade
      ColGroup 1 (x=192..383), rows 0..5:
        0: thrust, 1: swing, 2: missile, 3: skill, 4: spell, 5: item
      ColGroup 2 (x=384..575), rows 0..5:
        0: escape, 1: victory, 2: dying (危急/受创), 3: abnormal, 4: sleep, 5: dead
    """
    MOTIONS = [
        ["walk", "wait", "chant", "guard", "damage", "evade"],
        ["thrust", "swing", "missile", "skill", "spell", "item"],
        ["escape", "victory", "dying", "abnormal", "sleep", "dead"],
    ]
    im = Image.new("RGBA", (64 * 9, 64 * 6), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    outline = (24, 20, 30, 255)
    skin = (250, 214, 182, 255)
    is_bow = bool(palette.get("bow"))

    for cg in range(3):
        for row in range(6):
            mot = MOTIONS[cg][row]
            for f in range(3):
                ox = (cg * 3 + f) * 64
                oy = row * 64

                # Motion-specific offsets & poses (character faces LEFT toward enemies!)
                dx, dy = 0, 0
                hurt_flash = False
                if mot == "wait":
                    dy = -1 if f == 1 else 0
                elif mot == "walk":
                    dx = -2 + f * 2
                    dy = -2 if f == 1 else 0
                elif mot in ("damage", "dying"):
                    # EXPLICIT HERO DAMAGE / HIT RECOIL MOTION (主角受击动作)!
                    dx = [7, 12, 6][f] if mot == "damage" else 5
                    dy = [-3, -1, 1][f] if mot == "damage" else 3
                    hurt_flash = (mot == "damage")
                elif mot in ("swing", "thrust", "skill"):
                    dx = [-3, -8, -4][f]
                elif mot == "guard":
                    dx = 2
                elif mot == "evade":
                    dx = [4, 9, 4][f]
                elif mot == "victory":
                    dy = [0, -5, -3][f]

                if mot == "dead":
                    # Fallen horizontal pose
                    dr.ellipse((ox + 14, oy + 48, ox + 52, oy + 56), fill=(0, 0, 0, 90))
                    dr.rounded_rectangle((ox + 18, oy + 40, ox + 48, oy + 52), radius=4, fill=palette["cloth"], outline=outline)
                    dr.ellipse((ox + 10, oy + 36, ox + 26, oy + 52), fill=skin, outline=outline)
                    dr.pieslice((ox + 9, oy + 35, ox + 27, oy + 50), 150, 30, fill=palette["hair"], outline=outline)
                    continue

                cx, cy = ox + 32 + dx, oy + 34 + dy
                # Shadow
                dr.ellipse((ox + 18 + dx // 2, oy + 52, ox + 46 + dx // 2, oy + 59), fill=(0, 0, 0, 95))

                # Red impact aura behind hero during DAMAGE motion!
                if hurt_flash:
                    rad_h = [18, 24, 16][f]
                    dr.ellipse((cx - rad_h, cy - rad_h - 4, cx + rad_h, cy + rad_h - 4),
                               fill=(244, 63, 94, [115, 165, 85][f]), outline=(254, 202, 202, 210), width=2)

                # Back cape fluttering right
                if palette.get("cape"):
                    cape_dx = 6 if hurt_flash else (3 if f == 1 else 1)
                    dr.polygon([(cx - 4, cy - 8), (cx + 9, cy - 8), (cx + 16 + cape_dx, cy + 15), (cx - 2, cy + 14)],
                               fill=palette["cape"], outline=outline)

                # Legs
                l_off = (-3 if f == 0 else (3 if f == 2 else 0)) if mot == "walk" else (3 if hurt_flash else 0)
                dr.rounded_rectangle((cx - 8 - l_off, cy + 8, cx - 2 - l_off, cy + 20), radius=2, fill=(70, 46, 34, 255), outline=outline)
                dr.rounded_rectangle((cx + 2 + l_off, cy + 8, cx + 8 + l_off, cy + 20), radius=2, fill=(70, 46, 34, 255), outline=outline)

                # Torso (tinted warm crimson on peak hit frame f==1!)
                t_col = (235, 95, 110, 255) if (hurt_flash and f == 1) else palette["cloth"]
                dr.rounded_rectangle((cx - 10, cy - 9, cx + 10, cy + 10), radius=4, fill=t_col, outline=outline)
                dr.rectangle((cx - 9, cy + 1, cx + 9, cy + 4), fill=palette["trim"])

                # Head (facing left)
                hx, hy = cx + (3 if hurt_flash else 0), cy - 19 + (-2 if hurt_flash and f == 1 else 0)
                dr.ellipse((hx - 11, hy - 10, hx + 11, hy + 10), fill=skin, outline=outline)
                dr.pieslice((hx - 12, hy - 12, hx + 12, hy + 8), 160, 45, fill=palette["hair"], outline=outline)
                dr.rectangle((hx - 10, hy - 5, hx + 10, hy - 3), fill=palette["trim"])

                # Eyes: sharp >< grimace on DAMAGE/DYING, closed on chant/sleep, focused left otherwise!
                if mot in ("damage", "dying"):
                    # Painful >< eyes + open grit mouth!
                    dr.line((hx - 8, hy - 2, hx - 3, hy + 1), fill=(185, 28, 28, 255), width=2)
                    dr.line((hx - 3, hy + 1, hx - 8, hy + 4), fill=(185, 28, 28, 255), width=2)
                    dr.rectangle((hx - 6, hy + 5, hx - 1, hy + 8), fill=(153, 27, 27, 255))
                elif mot in ("chant", "sleep"):
                    dr.line((hx - 8, hy + 1, hx - 3, hy + 1), fill=outline, width=2)
                else:
                    dr.rectangle((hx - 7, hy - 1, hx - 4, hy + 3), fill=(20, 28, 46, 255))

                # Impact starburst sparks on front of chest during DAMAGE!
                if hurt_flash:
                    sx, sy = cx - 8, cy - 2
                    for ang_deg in (20, 75, 135, 205, 265, 325):
                        r0 = 3 + f * 2
                        r1 = 11 + f * 4
                        rd = math.radians(ang_deg)
                        dr.line((sx + int(r0 * math.cos(rd)), sy + int(r0 * math.sin(rd)),
                                 sx + int(r1 * math.cos(rd)), sy + int(r1 * math.sin(rd))),
                                fill=(254, 240, 138, 245), width=2)

                # Weapon / Shield / Victory pose
                if is_bow:
                    if mot in ("missile", "swing", "thrust", "skill"):
                        dr.arc((cx - 22, cy - 16, cx - 6, cy + 14), 100, 260, fill=(180, 118, 52, 255), width=3)
                        arr_x = cx - 14 - f * 7
                        dr.line((arr_x, cy - 1, arr_x + 16, cy - 1), fill=(167, 243, 208, 255), width=2)
                    elif mot == "victory":
                        dr.arc((cx - 12, cy - 30, cx + 8, cy - 12), 15, 165, fill=(180, 118, 52, 255), width=3)
                    else:
                        dr.arc((cx - 18, cy - 12, cx - 4, cy + 12), 105, 255, fill=(180, 118, 52, 255), width=3)
                else:
                    if mot in ("swing", "thrust", "skill"):
                        ang = [135, 185, 225][f] if mot == "swing" else [180, 180, 180][f]
                        ln = 22 if mot != "thrust" else (14 + f * 6)
                        rd = math.radians(ang)
                        wx, wy = cx - 8 + int(ln * math.cos(rd)), cy - 2 + int(ln * math.sin(rd))
                        dr.line((cx - 6, cy - 1, wx, wy), fill=(226, 240, 255, 255), width=4)
                        dr.line((cx - 6, cy - 1, wx, wy), fill=(56, 189, 248, 200), width=2)
                        if f >= 1:
                            dr.arc((cx - 28, cy - 24, cx + 8, cy + 18), 120, 245, fill=(125, 211, 252, 210), width=3)
                    elif mot == "guard":
                        dr.rounded_rectangle((cx - 18, cy - 10, cx - 9, cy + 10), radius=3, fill=(37, 99, 235, 255), outline=(253, 224, 71, 255), width=2)
                    elif mot == "victory":
                        dr.line((cx - 6, cy - 6, cx - 6, cy - 28 - f * 2), fill=(241, 245, 249, 255), width=4)
                        dr.ellipse((cx - 10, cy - 33 - f * 2, cx - 2, cy - 25 - f * 2), fill=(253, 224, 71, 180))
                    elif hurt_flash:
                        # Sword knocked downward/back during damage!
                        dr.line((cx - 4, cy + 4, cx - 16, cy + 16), fill=(203, 213, 225, 255), width=3)
                    else:
                        dr.line((cx - 8, cy + 1, cx - 20, cy - 11), fill=(226, 238, 255, 255), width=3)

    im.save(os.path.join(OUT, out_name))


def make_enemy_slime_portrait():
    """220x200 glossy translucent Emerald Forest Slime battler portrait."""
    W, H = 220, 200
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")

    # Ground shadow
    dr.ellipse((34, 156, 186, 188), fill=(0, 0, 0, 110))

    # Outer translucent emerald jelly body
    for k in range(14, 0, -1):
        p = k / 14.0
        r_col = int(16 + (110 - 16) * (1 - p))
        g_col = int(145 + (245 - 145) * (1 - p))
        b_col = int(115 + (195 - 115) * (1 - p))
        a_col = int(215 + 30 * (1 - p))
        pad = int((14 - k) * 2.2)
        dr.pieslice((28 + pad, 36 + pad, 192 - pad, 182 - pad // 2), 180, 360, fill=(r_col, g_col, b_col, a_col))
        dr.ellipse((28 + pad, 108 + pad // 2, 192 - pad, 174 - pad // 2), fill=(r_col, g_col, b_col, a_col))

    # Crisp dark-emerald outline & top jelly crest
    dr.arc((28, 36, 192, 182), 180, 360, fill=(6, 78, 59, 255), width=4)
    dr.arc((28, 108, 192, 174), 0, 180, fill=(6, 78, 59, 255), width=4)
    dr.ellipse((98, 22, 124, 46), fill=(52, 211, 153, 245), outline=(6, 78, 59, 255), width=3)

    # Inner glowing golden-cyan mana crystal core!
    pts_core = [(112, 76), (130, 100), (112, 126), (94, 100)]
    dr.polygon(pts_core, fill=(56, 189, 248, 185), outline=(224, 242, 254, 235))
    dr.polygon([(112, 84), (122, 100), (112, 116), (102, 100)], fill=(253, 224, 71, 210))

    # Glossy specular highlights & floating bubbles
    dr.ellipse((52, 58, 86, 82), fill=(255, 255, 255, 165))
    dr.ellipse((46, 86, 58, 98), fill=(255, 255, 255, 140))
    for bx, by, br in [(152, 92, 7), (164, 118, 5), (66, 128, 6), (20, 126, 8), (196, 132, 6)]:
        dr.ellipse((bx - br, by - br, bx + br, by + br), fill=(110, 231, 183, 220), outline=(6, 95, 70, 240), width=2)

    # Fierce cute monster eyes & mouth (facing right toward side-view party!)
    for ex in (86, 134):
        dr.ellipse((ex - 11, 104, ex + 11, 130), fill=(15, 23, 42, 255))
        dr.ellipse((ex - 4, 108, ex + 5, 117), fill=(255, 255, 255, 255))
        dr.ellipse((ex + 1, 120, ex + 6, 125), fill=(52, 211, 153, 255))
    dr.line((74, 98, 98, 106), fill=(6, 78, 59, 255), width=4)
    dr.line((146, 98, 122, 106), fill=(6, 78, 59, 255), width=4)
    dr.arc((98, 130, 126, 148), 0, 180, fill=(6, 78, 59, 255), width=3)

    im.save(os.path.join(OUT, "翠林史莱姆.png"))


def make_enemy_goblin_boss_portrait():
    """280x280 fierce Armored Goblin War-Chief battler portrait (facing right toward heroes!)."""
    W, H = 280, 280
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    out = (24, 18, 22, 255)
    g_skin = (101, 163, 78, 255)
    g_dark = (63, 112, 47, 255)

    # Ground shadow
    dr.ellipse((46, 236, 236, 268), fill=(0, 0, 0, 125))

    # Tattered crimson war-cloak billowing left
    dr.polygon([(88, 98), (168, 98), (154, 232), (118, 214), (92, 236), (66, 210), (36, 228)],
               fill=(153, 27, 27, 255), outline=out)
    dr.polygon([(92, 104), (144, 104), (126, 206), (72, 198)], fill=(185, 28, 28, 255))

    # Muscular legs & iron greaves
    for lx in (102, 148):
        dr.rounded_rectangle((lx, 178, lx + 26, 238), radius=6, fill=(68, 64, 60, 255), outline=out)
        dr.rectangle((lx + 2, 196, lx + 24, 206), fill=(168, 162, 158, 255), outline=out)
        dr.rounded_rectangle((lx - 2, 230, lx + 32, 248), radius=5, fill=(41, 37, 36, 255), outline=out)

    # Armored brigandine chest & skull belt buckle
    dr.rounded_rectangle((88, 104, 180, 188), radius=12, fill=(68, 52, 42, 255), outline=out)
    dr.polygon([(96, 110), (172, 110), (164, 156), (104, 156)], fill=(87, 83, 78, 255), outline=out)
    dr.rectangle((86, 166, 182, 180), fill=(41, 37, 36, 255), outline=out)
    dr.ellipse((124, 161, 148, 185), fill=(245, 158, 11, 255), outline=out)

    # Spiked iron shoulder pauldron
    dr.pieslice((68, 86, 126, 138), 170, 10, fill=(120, 113, 108, 255), outline=out)
    for sx_p, sy_p in [(76, 74), (96, 68), (114, 76)]:
        dr.polygon([(sx_p - 6, sy_p + 20), (sx_p, sy_p), (sx_p + 6, sy_p + 20)], fill=(229, 231, 235, 255), outline=out)

    # Goblin Head, pointed ears, iron helmet & horns!
    dr.polygon([(78, 64), (44, 52), (74, 84)], fill=g_skin, outline=out)
    dr.polygon([(176, 64), (206, 50), (180, 84)], fill=g_skin, outline=out)
    dr.ellipse((88, 42, 178, 116), fill=g_skin, outline=out)
    # Iron horned helm
    dr.pieslice((86, 32, 180, 92), 180, 360, fill=(82, 82, 91, 255), outline=out)
    dr.rectangle((86, 58, 180, 68), fill=(161, 161, 170, 255), outline=out)
    dr.polygon([(94, 46), (72, 14), (110, 38)], fill=(245, 245, 244, 255), outline=out)
    dr.polygon([(170, 46), (194, 14), (156, 38)], fill=(245, 245, 244, 255), outline=out)

    # Glowing amber eyes, hooked nose & fang grin
    for ex in (116, 152):
        dr.polygon([(ex - 11, 74), (ex + 11, 70), (ex + 9, 84), (ex - 9, 84)], fill=(127, 29, 29, 255), outline=out)
        dr.ellipse((ex - 5, 73, ex + 5, 83), fill=(251, 191, 36, 255))
    dr.polygon([(138, 78), (156, 90), (136, 94)], fill=g_dark, outline=out)
    dr.arc((110, 88, 164, 108), 10, 170, fill=out, width=3)
    dr.polygon([(118, 102), (123, 92), (128, 103)], fill=(255, 255, 255, 255), outline=out)
    dr.polygon([(148, 102), (153, 91), (158, 103)], fill=(255, 255, 255, 255), outline=out)

    # Right arm & Giant Spiked Iron War-Club!
    dr.rounded_rectangle((168, 114, 206, 142), radius=8, fill=g_skin, outline=out)
    # Heavy club shaft & spiked head
    dr.polygon([(188, 154), (200, 158), (242, 52), (220, 44)], fill=(120, 72, 36, 255), outline=out)
    dr.ellipse((206, 28, 258, 86), fill=(87, 83, 78, 255), outline=out)
    for ang in (0, 55, 115, 175, 235, 300):
        rd = math.radians(ang)
        cx_c, cy_c = 232, 57
        p0 = (cx_c + int(22 * math.cos(rd - 0.22)), cy_c + int(22 * math.sin(rd - 0.22)))
        p1 = (cx_c + int(38 * math.cos(rd)), cy_c + int(38 * math.sin(rd)))
        p2 = (cx_c + int(22 * math.cos(rd + 0.22)), cy_c + int(22 * math.sin(rd + 0.22)))
        dr.polygon([p0, p1, p2], fill=(229, 231, 235, 255), outline=out)

    im.save(os.path.join(OUT, "荒原哥布林头目.png"))


def make_treasure_chest_sheet():
    """!$传家宝箱.png (144x192, 3x4 48x48 object sheet: row 0 = closed, row 1..2 = opening, row 3 = fully open!)."""
    im = Image.new("RGBA", (144, 192), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    out = (30, 20, 12, 255)
    wood = (146, 64, 14, 255)
    wood_hi = (180, 83, 9, 255)
    gold = (251, 191, 36, 255)

    for row in range(4):
        for col in range(3):
            ox, oy = col * 48, row * 48
            dr.ellipse((ox + 6, oy + 36, ox + 42, oy + 45), fill=(0, 0, 0, 95))
            # Base box
            dr.rounded_rectangle((ox + 7, oy + 22, ox + 41, oy + 41), radius=3, fill=wood, outline=out, width=2)
            dr.rectangle((ox + 7, oy + 22, ox + 11, oy + 41), fill=gold, outline=out)
            dr.rectangle((ox + 37, oy + 22, ox + 41, oy + 41), fill=gold, outline=out)

            if row == 0:
                # Closed arched lid + gold lock
                dr.rounded_rectangle((ox + 6, oy + 11, ox + 42, oy + 24), radius=5, fill=wood_hi, outline=out, width=2)
                dr.rectangle((ox + 7, oy + 11, ox + 11, oy + 24), fill=gold, outline=out)
                dr.rectangle((ox + 37, oy + 11, ox + 41, oy + 24), fill=gold, outline=out)
                dr.rounded_rectangle((ox + 21, oy + 19, ox + 27, oy + 27), radius=2, fill=gold, outline=out)
            elif row in (1, 2):
                # Glowing half-open lid
                lift = 4 if row == 1 else 8
                dr.rectangle((ox + 9, oy + 18, ox + 39, oy + 24), fill=(254, 240, 138, 240))
                dr.rounded_rectangle((ox + 6, oy + 11 - lift, ox + 42, oy + 21 - lift // 2), radius=4, fill=wood_hi, outline=out, width=2)
            else:
                # Fully open empty interior + raised back lid
                dr.rounded_rectangle((ox + 6, oy + 4, ox + 42, oy + 17), radius=4, fill=(92, 40, 10, 255), outline=out, width=2)
                dr.rectangle((ox + 9, oy + 18, ox + 39, oy + 25), fill=(45, 22, 8, 255), outline=out)
                dr.rectangle((ox + 7, oy + 4, ox + 11, oy + 17), fill=gold, outline=out)
                dr.rectangle((ox + 37, oy + 4, ox + 41, oy + 17), fill=gold, outline=out)

    im.save(os.path.join(OUT, "!$传家宝箱.png"))


def make_monster_map_sheets():
    # 1) $翠林史莱姆.png (144x192, 3x4 48x48 bouncing emerald slime)
    im_s = Image.new("RGBA", (144, 192), (0, 0, 0, 0))
    dr_s = ImageDraw.Draw(im_s, "RGBA")
    for r in range(4):
        for c in range(3):
            ox, oy = c * 48, r * 48
            sq = -2 if c == 1 else (1 if c == 2 else 0)
            dr_s.ellipse((ox + 10, oy + 36, ox + 38, oy + 44), fill=(0, 0, 0, 90))
            dr_s.pieslice((ox + 9 - sq, oy + 14 + sq, ox + 39 + sq, oy + 42), 180, 360, fill=(52, 211, 153, 240), outline=(6, 78, 59, 255), width=2)
            dr_s.ellipse((ox + 9 - sq, oy + 28, ox + 39 + sq, oy + 41), fill=(52, 211, 153, 240), outline=(6, 78, 59, 255), width=2)
            if r != 3:
                sh = -3 if r == 1 else (3 if r == 2 else 0)
                dr_s.ellipse((ox + 17 + sh, oy + 25, ox + 21 + sh, oy + 30), fill=(15, 23, 42, 255))
                dr_s.ellipse((ox + 27 + sh, oy + 25, ox + 31 + sh, oy + 30), fill=(15, 23, 42, 255))
    im_s.save(os.path.join(OUT, "$翠林史莱姆.png"))

    # 2) $哥布林头目.png (144x192, 3x4 48x48 horned goblin boss sprite)
    im_g = Image.new("RGBA", (144, 192), (0, 0, 0, 0))
    dr_g = ImageDraw.Draw(im_g, "RGBA")
    gob_pal = {
        "hair": (82, 82, 91, 255),
        "cloth": (87, 63, 48, 255),
        "trim": (245, 158, 11, 255),
        "cape": (153, 27, 27, 255),
    }
    for r in range(4):
        for c in range(3):
            ox, oy = c * 48, r * 48
            draw_chibi_char(dr_g, ox, oy, gob_pal, dir_row=r, step=c, attack=False)
            # Re-tint face green + horns
            bob = -1 if c == 1 else 0
            if r != 3:
                dr_g.ellipse((ox + 15, oy + 11 + bob, ox + 33, oy + 24 + bob), fill=(101, 163, 78, 255), outline=(24, 18, 22, 255))
                dr_g.rectangle((ox + 18, oy + 15 + bob, ox + 21, oy + 18 + bob), fill=(251, 191, 36, 255))
                dr_g.rectangle((ox + 27, oy + 15 + bob, ox + 30, oy + 18 + bob), fill=(251, 191, 36, 255))
            dr_g.polygon([(ox + 14, oy + 9 + bob), (ox + 9, oy + 2 + bob), (ox + 18, oy + 7 + bob)], fill=(245, 245, 244, 255), outline=(24, 18, 22, 255))
            dr_g.polygon([(ox + 34, oy + 9 + bob), (ox + 39, oy + 2 + bob), (ox + 30, oy + 7 + bob)], fill=(245, 245, 244, 255), outline=(24, 18, 22, 255))
    im_g.save(os.path.join(OUT, "$哥布林头目.png"))


def make_dialogue_bust(filename: str, hair_col, cloth_col, cape_col, expr="calm", beard=False):
    W, H = 320, 420
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dr = ImageDraw.Draw(im, "RGBA")
    out = (24, 22, 34, 255)
    skin = (252, 220, 192, 255)

    # Cape & shoulders
    if cape_col:
        dr.polygon([(44, 238), (276, 238), (306, 420), (14, 420)], fill=cape_col, outline=out)
    dr.polygon([(66, 242), (254, 242), (282, 420), (38, 420)], fill=cloth_col, outline=out)
    dr.polygon([(136, 242), (184, 242), (196, 420), (124, 420)], fill=(251, 191, 36, 235), outline=out)

    # Neck & Face
    dr.rectangle((138, 196, 182, 252), fill=skin, outline=out)
    dr.ellipse((98, 76, 222, 218), fill=skin, outline=out)
    dr.pieslice((90, 58, 230, 178), 165, 15, fill=hair_col, outline=out)

    # Eyes & expression
    if expr == "smile":
        dr.arc((120, 136, 146, 152), 180, 360, fill=out, width=3)
        dr.arc((174, 136, 200, 152), 180, 360, fill=out, width=3)
        dr.arc((144, 172, 176, 192), 0, 180, fill=(185, 68, 68, 255), width=3)
    else:
        for ex in (133, 187):
            dr.ellipse((ex - 10, 136, ex + 10, 154), fill=(30, 58, 138, 255), outline=out)
            dr.ellipse((ex - 4, 139, ex + 2, 145), fill=(255, 255, 255, 255))
        dr.line((118, 128, 146, 133), fill=out, width=3)
        dr.line((202, 128, 174, 133), fill=out, width=3)
        dr.line((146, 182, 174, 182), fill=(153, 72, 62, 255), width=3)

    if beard:
        dr.polygon([(116, 176), (204, 176), (186, 266), (160, 286), (134, 266)], fill=(226, 232, 240, 255), outline=out)

    im.save(os.path.join(OUT, "busts", filename))


def main():
    hero_pal = {
        "hair": (59, 130, 246, 255),
        "cloth": (30, 64, 175, 255),
        "trim": (251, 191, 36, 255),
        "cape": (220, 38, 38, 255),
        "bow": False,
    }
    eileen_pal = {
        "hair": (245, 158, 11, 255),
        "cloth": (16, 185, 129, 255),
        "trim": (254, 240, 138, 255),
        "cape": (6, 95, 70, 255),
        "bow": True,
    }
    make_walk_and_attack_sheets("勇者亚伦", hero_pal)
    make_sv_battler_9x6("勇者亚伦_战斗.png", hero_pal)
    make_walk_and_attack_sheets("游侠艾琳", eileen_pal)
    make_sv_battler_9x6("游侠艾琳_战斗.png", eileen_pal)

    make_enemy_slime_portrait()
    make_enemy_goblin_boss_portrait()
    make_treasure_chest_sheet()
    make_monster_map_sheets()

    make_dialogue_bust("勇者_坚定.png", (59, 130, 246, 255), (30, 64, 175, 255), (220, 38, 38, 255), expr="calm")
    make_dialogue_bust("艾琳_微笑.png", (245, 158, 11, 255), (16, 185, 129, 255), (6, 95, 70, 255), expr="smile")
    make_dialogue_bust("村长_慈祥.png", (203, 213, 225, 255), (120, 53, 15, 255), (68, 64, 60, 255), expr="smile", beard=True)

    # Build a visual verification sheet of our generated enemy portraits, chest, and SV Hero DAMAGE row!
    preview = Image.new("RGB", (1024, 520), (18, 24, 36))
    pdr = ImageDraw.Draw(preview)
    fnt = ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 18, index=1)

    sl = Image.open(os.path.join(OUT, "翠林史莱姆.png"))
    gb = Image.open(os.path.join(OUT, "荒原哥布林头目.png"))
    ch = Image.open(os.path.join(OUT, "!$传家宝箱.png")).resize((216, 288), Image.Resampling.NEAREST)
    sv = Image.open(os.path.join(OUT, "勇者亚伦_战斗.png"))
    # Crop Row 4 Cols 0..2 (DAMAGE motion 3 frames) and Row 1 Cols 3..5 (SWING motion 3 frames)
    dmg_strip = sv.crop((0, 4 * 64, 192, 5 * 64)).resize((384, 128), Image.Resampling.NEAREST)
    swg_strip = sv.crop((192, 1 * 64, 384, 2 * 64)).resize((384, 128), Image.Resampling.NEAREST)

    preview.paste(sl, (24, 48), sl)
    pdr.text((48, 14), "敌人立绘①：翠林史莱姆", font=fnt, fill=(110, 231, 183))
    preview.paste(gb, (268, 20), gb)
    pdr.text((295, 14), "敌人立绘②：荒原哥布林头目", font=fnt, fill=(251, 191, 36))
    preview.paste(ch, (568, 42), ch)
    pdr.text((575, 14), "四态开合宝箱行走图", font=fnt, fill=(253, 224, 71))

    pdr.text((40, 315), "主角 9×6 侧视战斗图 · 受击动作 (damage 3帧：后仰+受创眼神+红闪星芒)：", font=fnt, fill=(244, 63, 94))
    preview.paste(dmg_strip, (40, 348), dmg_strip)
    pdr.text((520, 315), "主角侧视挥剑动作 (swing 3帧)：", font=fnt, fill=(125, 211, 252))
    preview.paste(swg_strip, (520, 348), swg_strip)

    preview.save("/tmp/hero_village_art_verify.jpg", quality=93)
    print("Generated all custom assets in /tmp/hero_village_art and saved /tmp/hero_village_art_verify.jpg!")


if __name__ == "__main__":
    main()
