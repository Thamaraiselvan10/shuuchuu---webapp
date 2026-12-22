import React from 'react';
import { cornerItem } from '../../../data/cornerItems';
import * as F from './furniture';
import * as D from './decor';
import * as C from './creatures';
import * as H from './people';

/*
 * Shuuchuu Corners models (GAME-7): one code-made low-poly model per catalog item. CornerModel picks it by the item's
 * `model` key and hands it the colours of the chosen variant. Origin: middle of the footprint on the floor
 * (wall pieces: middle of the piece, back on the wall), facing +z. No files, no network.
 */

const MODELS = {
    dresser: F.Dresser, wardrobe: F.Wardrobe, sideboard: F.Sideboard, chest: F.Chest, 'coat-stand': F.CoatStand, screen: F.Screen, fireplace: F.Fireplace,
    sofa: F.Sofa, armchair: F.Armchair, chair: F.Chair, stool: F.Stool, beanbag: F.Beanbag, 'rocking-chair': F.RockingChair, 'window-seat': F.WindowSeat,
    'coffee-table': F.CoffeeTable, 'dining-table': F.DiningTable, 'side-table': F.SideTable, desk: F.Desk, 'low-shelf': F.LowShelf, bookshelf: F.Bookshelf,
    'bed-double': F.BedDouble, 'bed-single': F.BedSingle, hammock: F.Hammock,
    counter: F.Counter, stove: F.Stove, fridge: F.Fridge, island: F.Island,
    'floor-lamp': D.FloorLamp, 'table-lamp': D.TableLamp, lantern: D.Lantern, 'wall-sconce': D.WallSconce,
    monstera: D.Monstera, cactus: D.Cactus, fern: D.Fern, 'fiddle-tree': D.FiddleTree, 'snake-plant': D.SnakePlant, succulents: D.Succulents,
    bonsai: D.Bonsai, palm: D.Palm, 'hanging-plant': D.HangingPlant,
    painting: D.Painting, window: D.Window, mirror: D.Mirror, 'wall-clock': D.WallClock, pennants: D.Pennants, photos: D.Photos, tapestry: D.Tapestry,
    'rug-round': D.RugRound, 'rug-rect': D.RugRect, 'rug-runner': D.RugRunner, 'rug-oval': D.RugOval,
    books: D.Books, mug: D.Mug, teapot: D.Teapot, candle: D.Candle, gifts: D.Gifts, cookies: D.Cookies, laptop: D.Laptop,
    'photo-frame': D.PhotoFrame, globe: D.Globe, radio: D.Radio,
    'cat-sleep': C.CatSleep, 'cat-sit': C.CatSit, dog: C.Dog, bunny: C.Bunny, bird: C.Bird, fishbowl: C.Fishbowl,
    'pine-tree': D.PineTree, snowman: D.Snowman, wreath: D.Wreath, 'string-lights': D.StringLights, 'snow-globe': D.SnowGlobe,
    'person-reading': H.Reading, 'person-baking': H.Baking, 'person-painting': H.Painting, 'person-violin': H.Violin, 'person-sleeping': H.Sleeping, 'person-mug': H.TeaBreak,
    'person-gift': H.GiftCarrier, 'person-gardening': H.Gardening, 'person-child': H.Child, 'person-hug': H.Hug, 'person-waving': H.Waving, 'person-knitting': H.Knitting,
    pumpkin: D.Pumpkin, 'star-lantern': D.StarLantern, vase: D.Vase,
};

export const MODEL_KEYS = Object.keys(MODELS);

/** variant: index into the item's variants (wraps, so a stale index never breaks). glow: lamps and candles shine. */
export const CornerModel = ({ itemId, variant = 0, glow = false }) => {
    const item = cornerItem(itemId);
    if (!item) return null;
    const M = MODELS[item.model];
    if (!M) return null;
    const vs = item.variants;
    const v = vs[((Number(variant) || 0) % vs.length + vs.length) % vs.length];
    const ms = item.modelScale;
    const el = <M v={v} glow={glow} itemId={itemId} />;
    return ms ? <group scale={ms}>{el}</group> : el;
};
